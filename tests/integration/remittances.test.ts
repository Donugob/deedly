import "dotenv/config";
import { renderToBuffer } from "@react-pdf/renderer";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDirectClient } from "@/db/direct";
import {
  chamberMemberships,
  chambers,
  clients,
  properties,
  units,
  users,
} from "@/db/schema";
import { formatMinorUnits, minorToWords } from "@/lib/money";
import { ForbiddenError } from "@/lib/rbac";
import { logPropertyExpense } from "@/modules/ledger/expense-service";
import { logRentPayment, voidLedgerGroup } from "@/modules/ledger/service";
import {
  approveRemittance,
  createAndPayRemittance,
  createRemittanceDraft,
  getRemittanceWithDetails,
  getUnsettledTrustEntries,
  markRemittancePaid,
  voidRemittance,
} from "@/modules/remittances/service";
import { assignTenancy } from "@/modules/tenancies/service";
import { RemittanceStatementDocument } from "@/pdf/remittance-statement";

const TEST_ADMIN_URL =
  process.env.DATABASE_TEST_URL ||
  "postgresql://postgres:deedly_test_pw@localhost:5433/deedly_test";
const TEST_APP_URL =
  "postgresql://deedly_app:deedly_app_test_pw@localhost:5433/deedly_test";

describe("Sprint 4 property expenses, client remittances & 3-column PDF statements (deedly_app RLS)", () => {
  const admin = createDirectClient(TEST_ADMIN_URL);
  const app = createDirectClient(TEST_APP_URL);

  let principalId: string;
  let accountantId: string;
  let chamberId: string;
  let clientId: string;
  let propertyAId: string;
  let propertyBId: string;
  let tenancyAId: string;
  let tenancyBId: string;
  let remittanceId: string;
  let expectedNetMinor: bigint;

  async function withTestChamber<T>(
    fn: (tx: Parameters<Parameters<typeof app.db.transaction>[0]>[0]) => Promise<T>,
  ): Promise<T> {
    return app.db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT set_config('app.current_chamber_id', ${chamberId}, true)`,
      );
      return fn(tx);
    });
  }

  async function getTrustBalance(): Promise<bigint> {
    return withTestChamber(async (tx) => {
      const rows = await tx.execute<{ bal: string }>(sql`
        SELECT COALESCE(net_trust_balance_minor, 0)::text AS bal
        FROM v_client_trust_balances
        WHERE chamber_id = ${chamberId}::uuid AND client_id = ${clientId}::uuid
      `);
      return BigInt(rows[0]?.bal ?? "0");
    });
  }

  beforeAll(async () => {
    const suffix = crypto.randomUUID().slice(0, 8);
    const [p] = await admin.db
      .insert(users)
      .values({
        fullName: "Principal Partner",
        email: `remit-principal-${suffix}@deedly.local`,
      })
      .returning();
    principalId = p.id;

    const [a] = await admin.db
      .insert(users)
      .values({
        fullName: "Chambers Accountant",
        email: `remit-acct-${suffix}@deedly.local`,
      })
      .returning();
    accountantId = a.id;

    const [ch] = await admin.db
      .insert(chambers)
      .values({
        name: `Remit Chambers ${suffix}`,
        slug: `remit-chambers-${suffix}`,
        email: `remit-${suffix}@deedly.local`,
        defaultCommissionBps: 1000, // 10%
      })
      .returning();
    chamberId = ch.id;

    await admin.db.insert(chamberMemberships).values([
      { chamberId, userId: principalId, role: "PRINCIPAL", isActive: true },
      { chamberId, userId: accountantId, role: "ACCOUNTANT", isActive: true },
    ]);

    await withTestChamber(async (tx) => {
      const [cl] = await tx
        .insert(clients)
        .values({
          chamberId,
          clientType: "INDIVIDUAL",
          fullName: "Chief Okonkwo",
          phone: "+2348039990001",
          bankName: "GTBank",
          accountNumber: "0123456789",
          accountName: "Chief Okonkwo",
        })
        .returning();
      clientId = cl.id;

      const [propA] = await tx
        .insert(properties)
        .values({
          chamberId,
          clientId,
          title: "Okonkwo Villa",
          propertyType: "DUPLEX",
          addressLine: "5 Banana Island Rd",
          city: "Lagos",
          state: "Lagos",
        })
        .returning();
      propertyAId = propA.id;

      const [propB] = await tx
        .insert(properties)
        .values({
          chamberId,
          clientId,
          title: "Okonkwo Annex",
          propertyType: "BUNGALOW",
          addressLine: "14 Victoria Island Close",
          city: "Lagos",
          state: "Lagos",
        })
        .returning();
      propertyBId = propB.id;

      const [unitA] = await tx
        .insert(units)
        .values({
          chamberId,
          propertyId: propertyAId,
          unitLabel: "Main Wing",
          unitCategory: "RESIDENTIAL",
          currency: "NGN",
          targetAnnualRentMinor: 200_000_000n,
        })
        .returning();

      const [unitB] = await tx
        .insert(units)
        .values({
          chamberId,
          propertyId: propertyBId,
          unitLabel: "BQ Flat",
          unitCategory: "RESIDENTIAL",
          currency: "NGN",
          targetAnnualRentMinor: 100_000_000n,
        })
        .returning();

      const tA = await assignTenancy(tx, {
        chamberId,
        actorUserId: principalId,
        unitId: unitA.id,
        newTenant: { fullName: "Tenant A", phone: "+2348010000001" },
        tenancyType: "YEARLY",
        agreedRentMinor: 200_000_000n, // ₦2,000,000
        cautionDepositMinor: 20_000_000n, // isolated from LANDLORD_TRUST
        cautionDepositCollected: true,
        agencyFeeMinor: 20_000_000n, // isolated from LANDLORD_TRUST
        startDate: "2026-01-01",
      });
      tenancyAId = tA.tenancyId;

      const tB = await assignTenancy(tx, {
        chamberId,
        actorUserId: principalId,
        unitId: unitB.id,
        newTenant: { fullName: "Tenant B", phone: "+2348010000002" },
        tenancyType: "YEARLY",
        agreedRentMinor: 100_000_000n, // ₦1,000,000
        startDate: "2026-01-01",
      });
      tenancyBId = tB.tenancyId;
    });
  });

  afterAll(async () => {
    await app.client.end();
    await admin.client.end();
  });

  it("carries forward property expense deficit and rejects negative remittance payout", async () => {
    const exp = await withTestChamber((tx) =>
      logPropertyExpense(tx, {
        chamberId,
        actorUserId: accountantId,
        role: "ACCOUNTANT",
        propertyId: propertyBId,
        amountMinor: 25_000_000n, // ₦250,000 roof repair
        expenseInstructionRef: "Landlord WhatsApp Approval 03-Feb",
        description: "Emergency roof repair on Okonkwo Annex",
      }),
    );

    expect(exp.fundBucket).toBe("LANDLORD_TRUST");
    expect(await getTrustBalance()).toBe(-25_000_000n);

    // Attempting to draft remittance with only expense debit -> rejected cleanly
    await expect(
      withTestChamber((tx) =>
        createRemittanceDraft(tx, {
          chamberId,
          actorUserId: accountantId,
          role: "ACCOUNTANT",
          clientId,
          currency: "NGN",
          ledgerEntryIds: [exp.id],
        }),
      ),
    ).rejects.toThrow("Net payout cannot be negative");
  });

  it("reconciles multi-property rent, management fees, and carried-forward expense to exact zero on payout", async () => {
    // Log rent across Property A (₦2,000,000) and Property B (₦1,000,000)
    await withTestChamber(async (tx) => {
      await logRentPayment(tx, {
        chamberId,
        actorUserId: accountantId,
        tenancyId: tenancyAId,
        amountPaidMinor: 200_000_000n,
        paymentMethod: "BANK_TRANSFER",
        idempotencyKey: `remit-rent-a-${crypto.randomUUID()}`,
      });
      await logRentPayment(tx, {
        chamberId,
        actorUserId: accountantId,
        tenancyId: tenancyBId,
        amountPaidMinor: 100_000_000n,
        paymentMethod: "BANK_TRANSFER",
        idempotencyKey: `remit-rent-b-${crypto.randomUUID()}`,
      });
    });

    // Gross = ₦3,000,000 (300,000,000 kobo)
    // Management fees (10%) = ₦300,000 (30,000,000 kobo)
    // Property B Expense = ₦250,000 (25,000,000 kobo)
    // Expected Net Payout = ₦2,450,000 (245,000,000 kobo) — caution deposit & agency fee EXCLUDED!
    expectedNetMinor = 245_000_000n;
    expect(await getTrustBalance()).toBe(expectedNetMinor);

    const unsettled = await withTestChamber((tx) =>
      getUnsettledTrustEntries(tx, chamberId, clientId, "NGN"),
    );
    // 2 RENT_PAYMENT + 2 MANAGEMENT_FEE + 1 PROPERTY_EXPENSE = 5 entries
    expect(unsettled).toHaveLength(5);

    const draft = await withTestChamber((tx) =>
      createRemittanceDraft(tx, {
        chamberId,
        actorUserId: accountantId,
        role: "ACCOUNTANT",
        clientId,
        currency: "NGN",
        ledgerEntryIds: unsettled.map((e) => e.id),
        notes: "Combined settlement across Okonkwo Villa & Annex",
      }),
    );
    remittanceId = draft.id;
    expect(draft.statementNumber).toMatch(/^STM-\d{4}-0001$/);
    expect(draft.grossCollectedMinor).toBe(300_000_000n);
    expect(draft.totalDeductionsMinor).toBe(55_000_000n);
    expect(draft.netPayoutMinor).toBe(expectedNetMinor);

    // Double allocation is impossible while DRAFT exists
    await expect(
      withTestChamber((tx) =>
        createRemittanceDraft(tx, {
          chamberId,
          actorUserId: accountantId,
          role: "ACCOUNTANT",
          clientId,
          currency: "NGN",
          ledgerEntryIds: [unsettled[0].id],
        }),
      ),
    ).rejects.toThrow("already allocated");

    // Approve & mark PAID -> trust balance reconciles to EXACT ZERO
    const approved = await withTestChamber((tx) =>
      approveRemittance(tx, {
        chamberId,
        actorUserId: principalId,
        role: "PRINCIPAL",
        remittanceId,
      }),
    );
    expect(approved.status).toBe("APPROVED");

    const paid = await withTestChamber((tx) =>
      markRemittancePaid(tx, {
        chamberId,
        actorUserId: principalId,
        role: "PRINCIPAL",
        remittanceId,
        bankReference: "NIP-2026-998877",
      }),
    );
    expect(paid.remittance.status).toBe("PAID");
    expect(await getTrustBalance()).toBe(0n);

    // Render 3-column PDF statement
    const detail = await withTestChamber((tx) =>
      getRemittanceWithDetails(tx, chamberId, remittanceId),
    );
    expect(detail).not.toBeNull();
    const pdfBuf = await renderToBuffer(
      RemittanceStatementDocument({
        chamber: { name: "Remit Chambers", email: "remit@deedly.local" },
        statementNumber: detail!.remittance.statementNumber,
        status: detail!.remittance.status,
        issueDate: "2026-03-01",
        paidDate: "2026-03-01",
        bankReference: "NIP-2026-998877",
        clientName: detail!.client.fullName,
        clientBankName: detail!.client.bankName,
        clientAccountNumber: detail!.client.accountNumber,
        clientAccountName: detail!.client.accountName,
        grossCollectedFormatted: formatMinorUnits(
          detail!.remittance.grossCollectedMinor,
          "NGN",
        ),
        totalDeductionsFormatted: formatMinorUnits(
          detail!.remittance.totalDeductionsMinor,
          "NGN",
        ),
        netPayoutFormatted: formatMinorUnits(
          detail!.remittance.netPayoutMinor,
          "NGN",
        ),
        netPayoutInWords: minorToWords(detail!.remittance.netPayoutMinor, "NGN"),
        preparedByName: "Chambers Accountant",
        approvedByName: "Principal Partner",
        items: detail!.items.map(({ entry, propertyTitle, unitLabel }) => ({
          date: entry.transactionDate,
          propertyTitle,
          unitLabel,
          entryType: entry.entryType,
          description: entry.description,
          reference: entry.receiptNumber || entry.expenseInstructionRef,
          creditFormatted:
            entry.direction === "CREDIT"
              ? formatMinorUnits(entry.amountMinor, "NGN")
              : "—",
          debitFormatted:
            entry.direction === "DEBIT"
              ? formatMinorUnits(entry.amountMinor, "NGN")
              : "—",
        })),
      }),
    );
    expect(pdfBuf.subarray(0, 5).toString("utf8")).toBe("%PDF-");
  }, 20_000);

  it("restricts voiding a PAID remittance to PRINCIPAL and restores balance + unsettled entries cleanly", async () => {
    // Accountant cannot void a PAID remittance (ledger:void is PRINCIPAL-only)
    await expect(
      withTestChamber((tx) =>
        voidRemittance(tx, {
          chamberId,
          actorUserId: accountantId,
          role: "ACCOUNTANT",
          remittanceId,
          voidReason: "Bank transfer bounced",
        }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);

    // Principal voids PAID remittance -> reversal entry restores trust balance & releases entries
    const voided = await withTestChamber((tx) =>
      voidRemittance(tx, {
        chamberId,
        actorUserId: principalId,
        role: "PRINCIPAL",
        remittanceId,
        voidReason: "NIP transfer returned by beneficiary bank",
      }),
    );
    expect(voided.remittance.status).toBe("VOIDED");
    expect(voided.reversalEntryId).toBeTruthy();
    expect(await getTrustBalance()).toBe(expectedNetMinor);

    // All 5 entries are cleanly available again for a replacement remittance!
    const unsettledAfterVoid = await withTestChamber((tx) =>
      getUnsettledTrustEntries(tx, chamberId, clientId, "NGN"),
    );
    expect(unsettledAfterVoid).toHaveLength(5);
  });

  it("supports 1-step createAndPayRemittance and direct DRAFT->PAID for approvers while blocking preparer-only staff", async () => {
    const unsettled = await withTestChamber((tx) =>
      getUnsettledTrustEntries(tx, chamberId, clientId, "NGN"),
    );
    expect(unsettled).toHaveLength(5);

    const preparerOnlyOverrides = {
      ACCOUNTANT: ["remittance:prepare" as const],
    };

    // 1. Preparer-only Accountant (no remittance:approve) cannot use 1-step createAndPayRemittance
    await expect(
      withTestChamber((tx) =>
        createAndPayRemittance(tx, {
          chamberId,
          actorUserId: accountantId,
          role: "ACCOUNTANT",
          rolePermissions: preparerOnlyOverrides,
          clientId,
          currency: "NGN",
          ledgerEntryIds: unsettled.map((e) => e.id),
          bankReference: "ACCT-BLOCKED-REF",
        }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);

    // 2. Principal uses 1-step createAndPayRemittance -> PAID in one atomic tx, balance = 0
    const oneStep = await withTestChamber((tx) =>
      createAndPayRemittance(tx, {
        chamberId,
        actorUserId: principalId,
        role: "PRINCIPAL",
        clientId,
        currency: "NGN",
        ledgerEntryIds: unsettled.map((e) => e.id),
        bankReference: "NIP-2026-ONESTEP-01",
      }),
    );
    expect(oneStep.remittance.status).toBe("PAID");
    expect(oneStep.remittance.approvedBy).toBe(principalId);
    expect(oneStep.payoutLedgerEntryId).toBeTruthy();
    expect(await getTrustBalance()).toBe(0n);

    // Void to release entries for direct DRAFT -> PAID test
    await withTestChamber((tx) =>
      voidRemittance(tx, {
        chamberId,
        actorUserId: principalId,
        role: "PRINCIPAL",
        remittanceId: oneStep.remittance.id,
        voidReason: "Testing direct draft payout path",
      }),
    );
    expect(await getTrustBalance()).toBe(expectedNetMinor);

    // 3. Preparer-only Accountant drafts a statement, cannot mark PAID, Principal pays DRAFT directly
    const draft = await withTestChamber((tx) =>
      createRemittanceDraft(tx, {
        chamberId,
        actorUserId: accountantId,
        role: "ACCOUNTANT",
        rolePermissions: preparerOnlyOverrides,
        clientId,
        currency: "NGN",
        ledgerEntryIds: unsettled.map((e) => e.id),
      }),
    );
    expect(draft.status).toBe("DRAFT");

    await expect(
      withTestChamber((tx) =>
        markRemittancePaid(tx, {
          chamberId,
          actorUserId: accountantId,
          role: "ACCOUNTANT",
          rolePermissions: preparerOnlyOverrides,
          remittanceId: draft.id,
          bankReference: "ACCT-BLOCKED-2",
        }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);

    const directPaid = await withTestChamber((tx) =>
      markRemittancePaid(tx, {
        chamberId,
        actorUserId: principalId,
        role: "PRINCIPAL",
        remittanceId: draft.id,
        bankReference: "NIP-2026-DIRECT-02",
      }),
    );
    expect(directPaid.remittance.status).toBe("PAID");
    expect(directPaid.remittance.approvedBy).toBe(principalId);
    expect(await getTrustBalance()).toBe(0n);
  });

  it("blocks voiding entries allocated to a DRAFT remittance and serializes concurrent draft allocations (H-2)", async () => {
    const payment = await withTestChamber((tx) =>
      logRentPayment(tx, {
        chamberId,
        actorUserId: accountantId,
        tenancyId: tenancyAId,
        amountPaidMinor: 100_000_000n,
        paymentMethod: "BANK_TRANSFER",
        idempotencyKey: `remit-race-${crypto.randomUUID()}`,
      }),
    );

    // Concurrent draft creation targeting the exact same rent entry -> exactly 1 succeeds
    const [r1, r2] = await Promise.allSettled([
      withTestChamber((tx) =>
        createRemittanceDraft(tx, {
          chamberId,
          actorUserId: accountantId,
          role: "ACCOUNTANT",
          clientId,
          currency: "NGN",
          ledgerEntryIds: [payment.receiptEntryId],
        }),
      ),
      withTestChamber((tx) =>
        createRemittanceDraft(tx, {
          chamberId,
          actorUserId: accountantId,
          role: "ACCOUNTANT",
          clientId,
          currency: "NGN",
          ledgerEntryIds: [payment.receiptEntryId],
        }),
      ),
    ]);

    const fulfilled = [r1, r2].filter((r) => r.status === "fulfilled");
    const rejected = [r1, r2].filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    // Voiding a ledger entry while it is allocated to a DRAFT remittance must be blocked
    await expect(
      withTestChamber((tx) =>
        voidLedgerGroup(tx, {
          chamberId,
          actorUserId: principalId,
          role: "PRINCIPAL",
          transactionGroupId: payment.transactionGroupId,
          reason: "Attempting void while allocated to draft",
        }),
      ),
    ).rejects.toThrow(/active remittance/i);
  });
});
