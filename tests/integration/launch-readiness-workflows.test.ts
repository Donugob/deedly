import "dotenv/config";
import { and, eq, isNull, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { ChamberTx } from "@/db";
import { createDirectClient } from "@/db/direct";
import * as schema from "@/db/schema";
import {
  getTenancyCautionDepositBalance,
  settleCautionDeposit,
} from "@/modules/ledger/caution-service";
import { logPropertyExpense } from "@/modules/ledger/expense-service";
import { logRentPayment } from "@/modules/ledger/service";
import { logServiceChargePayment } from "@/modules/ledger/service-charge-service";
import {
  draftNotice,
  markNoticeServed,
  verifyNoticeByCounsel,
  waiveNotice,
} from "@/modules/notices/service";
import { assignTenancy, openNextRentCycle } from "@/modules/tenancies/service";
import {
  archiveDocument,
  authorizeDocumentDownload,
  confirmDocumentUpload,
} from "@/modules/vault/service";

const TEST_APP_URL =
  "postgresql://deedly_app:deedly_app_test_pw@localhost:5433/deedly_test";

describe("Launch readiness workflows: caution deposits, service charge isolation & vault archiving (RLS)", () => {
  const app = createDirectClient(TEST_APP_URL);
  let chamberId = "";
  let principalId = "";
  let clientId = "";
  let propertyId = "";
  let unitId = "";
  let tenancyId = "";

  async function withChamber<T>(
    cid: string,
    fn: (tx: ChamberTx) => Promise<T>,
  ): Promise<T> {
    return app.db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT set_config('app.current_chamber_id', ${cid}, true)`,
      );
      return fn(tx as unknown as ChamberTx);
    });
  }

  beforeAll(async () => {
    const unique = crypto.randomUUID().slice(0, 8);
    const [principal] = await app.db
      .insert(schema.users)
      .values({
        fullName: "Launch Test Principal",
        email: `launch-principal-${unique}@deedly.local`,
        emailVerified: true,
      })
      .returning();
    principalId = principal.id;

    const [chamber] = await app.db
      .insert(schema.chambers)
      .values({
        name: `Launch Test Chambers ${unique}`,
        slug: `launch-test-${unique}`,
        email: `launch-${unique}@deedly.local`,
      })
      .returning();
    chamberId = chamber.id;

    await app.db.insert(schema.chamberMemberships).values({
      chamberId,
      userId: principalId,
      role: "PRINCIPAL",
      isActive: true,
    });

    await withChamber(chamberId, async (tx) => {
      const [client] = await tx
        .insert(schema.clients)
        .values({
          chamberId,
          clientType: "INDIVIDUAL",
          fullName: "Chief Launch Landlord",
          phone: "+2348090001111",
          email: "landlord@deedly.local",
        })
        .returning();
      clientId = client.id;

      const [prop] = await tx
        .insert(schema.properties)
        .values({
          chamberId,
          clientId,
          title: "Victoria Court",
          propertyType: "BLOCK_OF_FLATS",
          addressLine: "14 Adeola Odeku",
          city: "Victoria Island",
          state: "Lagos",
        })
        .returning();
      propertyId = prop.id;

      const [unit] = await tx
        .insert(schema.units)
        .values({
          chamberId,
          propertyId,
          unitLabel: "Flat 3B",
          unitCategory: "RESIDENTIAL",
        })
        .returning();
      unitId = unit.id;

      const assigned = await assignTenancy(tx, {
        chamberId,
        actorUserId: principalId,
        unitId,
        newTenant: {
          fullName: "Ngozi Tenant",
          phone: "+2348090002222",
          email: "tenant@deedly.local",
        },
        tenancyType: "YEARLY",
        jurisdictionState: "Lagos",
        agreedRentMinor: 400_000_000n,
        currency: "NGN",
        startDate: "2026-01-01",
        cautionDepositMinor: 30_000_000n, // NGN 300,000
        cautionDepositCollected: true,
      });
      tenancyId = assigned.tenancyId;
    });
  });

  afterAll(async () => {
    await app.client.end();
  });

  it("settles a held caution deposit with repair deduction + refund and prevents over-refund/double-refund", async () => {
    const initialBal = await withChamber(chamberId, (tx) =>
      getTenancyCautionDepositBalance(tx, chamberId, tenancyId),
    );
    expect(initialBal).toBe(30_000_000n);

    // Reject over-refund (> held balance)
    await expect(
      withChamber(chamberId, (tx) =>
        settleCautionDeposit(tx, {
          chamberId,
          actorUserId: principalId,
          role: "PRINCIPAL",
          tenancyId,
          refundMinor: 35_000_000n,
        }),
      ),
    ).rejects.toThrow(/cannot exceed/i);

    // Settle with NGN 50,000 repair deduction + NGN 250,000 refund
    const settled = await withChamber(chamberId, (tx) =>
      settleCautionDeposit(tx, {
        chamberId,
        actorUserId: principalId,
        role: "PRINCIPAL",
        tenancyId,
        refundMinor: 25_000_000n,
        damageDeductionMinor: 5_000_000n,
        damageReason: "Kitchen cabinet repair per handover inspection",
        bankReference: "NIP-CAUTION-01",
      }),
    );
    expect(settled.remainingMinor).toBe(0n);
    expect(settled.entryIds).toHaveLength(2);

    const afterBal = await withChamber(chamberId, (tx) =>
      getTenancyCautionDepositBalance(tx, chamberId, tenancyId),
    );
    expect(afterBal).toBe(0n);

    // Second settlement must fail (double-refund guard)
    await expect(
      withChamber(chamberId, (tx) =>
        settleCautionDeposit(tx, {
          chamberId,
          actorUserId: principalId,
          role: "PRINCIPAL",
          tenancyId,
          refundMinor: 1_000_000n,
        }),
      ),
    ).rejects.toThrow(/does not hold an unsettled caution deposit/i);
  });

  it("isolates service charge collections and estate expenses from landlord rent trust", async () => {
    const scReceipt = await withChamber(chamberId, (tx) =>
      logServiceChargePayment(tx, {
        chamberId,
        actorUserId: principalId,
        role: "PRINCIPAL",
        tenancyId,
        amountMinor: 50_000_000n, // NGN 500,000
        description: "2026 Estate Diesel & Security",
      }),
    );
    expect(scReceipt.fundBucket).toBe("SERVICE_CHARGE");
    expect(scReceipt.receiptNumber).toMatch(/^RCP-\d{4}-\d{4}$/);

    const scExpense = await withChamber(chamberId, (tx) =>
      logPropertyExpense(tx, {
        chamberId,
        actorUserId: principalId,
        role: "PRINCIPAL",
        propertyId,
        fundBucket: "SERVICE_CHARGE",
        amountMinor: 15_000_000n, // NGN 150,000
        expenseInstructionRef: "Estate Committee #4",
        description: "Monthly generator diesel supply",
      }),
    );
    expect(scExpense.fundBucket).toBe("SERVICE_CHARGE");

    // Landlord trust balance must remain 0 (completely untouched by service charge)
    const trustRows = await withChamber(chamberId, (tx) =>
      tx.execute<{ net_trust_balance_minor: string }>(sql`
        SELECT COALESCE(SUM(net_trust_balance_minor), 0)::text AS net_trust_balance_minor
        FROM v_client_trust_balances
        WHERE chamber_id = ${chamberId}::uuid AND client_id = ${clientId}::uuid
      `),
    );
    expect(BigInt(trustRows[0]?.net_trust_balance_minor ?? "0")).toBe(0n);
  });

  it("archives a vault document cleanly, hiding it from active listings and blocking downloads", async () => {
    const uploaded = await withChamber(chamberId, (tx) =>
      confirmDocumentUpload(tx, {
        chamberId,
        actorUserId: principalId,
        role: "PRINCIPAL",
        documentCategory: "TENANCY_AGREEMENT",
        fileName: "blurry-scan.pdf",
        storageKey: `/deedly/${chamberId}/blurry-scan.pdf`,
        mimeType: "application/pdf",
        fileSizeBytes: 12000n,
        propertyId,
      }),
    );

    const archived = await withChamber(chamberId, (tx) =>
      archiveDocument(tx, {
        chamberId,
        actorUserId: principalId,
        role: "PRINCIPAL",
        documentId: uploaded.id,
      }),
    );
    expect(archived.archivedAt).toBeTruthy();

    // Active listing excludes archived doc
    const activeDocs = await withChamber(chamberId, (tx) =>
      tx
        .select()
        .from(schema.documents)
        .where(
          and(
            eq(schema.documents.chamberId, chamberId),
            eq(schema.documents.id, uploaded.id),
            isNull(schema.documents.archivedAt),
          ),
        ),
    );
    expect(activeDocs).toHaveLength(0);

    // Download authorization rejects archived doc
    await expect(
      withChamber(chamberId, (tx) =>
        authorizeDocumentDownload(tx, {
          chamberId,
          actorUserId: principalId,
          role: "PRINCIPAL",
          documentId: uploaded.id,
        }),
      ),
    ).rejects.toThrow(/Document not found/i);
  });

  it("auto-opens Cycle #2 when a Notice to Quit is waived after Cycle #1 was paid during NOTICE_SERVED", async () => {
    const [unit2] = await withChamber(chamberId, (tx) =>
      tx
        .insert(schema.units)
        .values({
          chamberId,
          propertyId,
          unitLabel: "Shop B-Waiver",
          unitCategory: "COMMERCIAL",
        })
        .returning(),
    );

    const assigned = await withChamber(chamberId, (tx) =>
      assignTenancy(tx, {
        chamberId,
        actorUserId: principalId,
        unitId: unit2.id,
        newTenant: {
          fullName: "Chukwuma Regression Tenant",
          phone: "+2348090003333",
        },
        tenancyType: "YEARLY",
        jurisdictionState: "Imo State",
        agreedRentMinor: 350_000_000n,
        currency: "NGN",
        startDate: "2026-01-02",
      }),
    );

    // 1. Draft, verify & serve Notice to Quit -> status becomes NOTICE_SERVED
    const notice = await withChamber(chamberId, async (tx) => {
      const drafted = await draftNotice(tx, {
        chamberId,
        actorUserId: principalId,
        role: "PRINCIPAL",
        tenancyId: assigned.tenancyId,
        noticeType: "NOTICE_TO_QUIT",
        asOfDate: "2026-05-01",
      });
      await verifyNoticeByCounsel(tx, {
        chamberId,
        actorUserId: principalId,
        role: "PRINCIPAL",
        noticeId: drafted.id,
      });
      return markNoticeServed(tx, {
        chamberId,
        actorUserId: principalId,
        role: "PRINCIPAL",
        noticeId: drafted.id,
        servedDate: "2026-05-02",
        expiresDate: "2027-01-01",
        serviceMethod: "PERSONAL",
        servedByName: "Court Bailiff",
      });
    });

    // 2. Log full Cycle #1 payment while NOTICE_SERVED -> Cycle #1 PAID, Cycle #2 NOT auto-created
    const payment = await withChamber(chamberId, (tx) =>
      logRentPayment(tx, {
        chamberId,
        actorUserId: principalId,
        tenancyId: assigned.tenancyId,
        idempotencyKey: crypto.randomUUID(),
        amountPaidMinor: 350_000_000n,
        paymentMethod: "BANK_TRANSFER",
        transactionDate: "2026-06-01",
      }),
    );
    expect(payment.cycleStatus).toBe("PAID");
    expect(payment.cycleAdvanced).toBe(false);

    // 3. Waive notice & restore tenancy ACTIVE -> must auto-open Cycle #2!
    await withChamber(chamberId, (tx) =>
      waiveNotice(tx, {
        chamberId,
        actorUserId: principalId,
        role: "PRINCIPAL",
        noticeId: notice.id,
        waivedReason: "Landlord instruction after full rent payment",
        restoreTenancyActive: true,
      }),
    );

    const cyclesAfterWaive = await withChamber(chamberId, (tx) =>
      tx
        .select()
        .from(schema.rentCycles)
        .where(
          and(
            eq(schema.rentCycles.chamberId, chamberId),
            eq(schema.rentCycles.tenancyId, assigned.tenancyId),
          ),
        ),
    );
    expect(cyclesAfterWaive).toHaveLength(2);
    const cycle2 = cyclesAfterWaive.find((c) => c.cycleNumber === 2);
    expect(cycle2?.status).toBe("OPEN");
    expect(cycle2?.periodStart).toBe("2027-01-02");
    expect(cycle2?.periodEnd).toBe("2028-01-01");
  });

  it("allows manual lease renewal via openNextRentCycle on a paid FIXED_TERM tenancy and guards duplicates", async () => {
    const [unit3] = await withChamber(chamberId, (tx) =>
      tx
        .insert(schema.units)
        .values({
          chamberId,
          propertyId,
          unitLabel: "Suite Fixed-1",
          unitCategory: "COMMERCIAL",
        })
        .returning(),
    );

    const assigned = await withChamber(chamberId, (tx) =>
      assignTenancy(tx, {
        chamberId,
        actorUserId: principalId,
        unitId: unit3.id,
        newTenant: {
          fullName: "Fixed Term Tenant",
          phone: "+2348090004444",
        },
        tenancyType: "FIXED_TERM",
        jurisdictionState: "Lagos",
        agreedRentMinor: 500_000_000n,
        currency: "NGN",
        startDate: "2026-01-01",
        customEndDate: "2026-12-31",
      }),
    );

    await withChamber(chamberId, (tx) =>
      logRentPayment(tx, {
        chamberId,
        actorUserId: principalId,
        tenancyId: assigned.tenancyId,
        idempotencyKey: crypto.randomUUID(),
        amountPaidMinor: 500_000_000n,
        paymentMethod: "BANK_TRANSFER",
        transactionDate: "2026-01-05",
      }),
    );

    const renewed = await withChamber(chamberId, (tx) =>
      openNextRentCycle(tx, {
        chamberId,
        actorUserId: principalId,
        tenancyId: assigned.tenancyId,
        newAgreedRentMinor: 600_000_000n,
        customPeriodEnd: "2027-12-31",
        reason: "Agreed 1-year fixed-term renewal at revised rent",
      }),
    );
    expect(renewed.alreadyOpen).toBe(false);
    expect(renewed.cycle.cycleNumber).toBe(2);
    expect(renewed.cycle.periodStart).toBe("2027-01-01");
    expect(renewed.cycle.periodEnd).toBe("2027-12-31");
    expect(renewed.cycle.rentDueMinor).toBe(600_000_000n);

    // Calling again while Cycle #2 is OPEN must throw
    await expect(
      withChamber(chamberId, (tx) =>
        openNextRentCycle(tx, {
          chamberId,
          actorUserId: principalId,
          tenancyId: assigned.tenancyId,
        }),
      ),
    ).rejects.toThrow(/already has an open rent cycle/i);
  });
});
