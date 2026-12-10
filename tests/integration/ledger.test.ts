import "dotenv/config";
import { renderToBuffer } from "@react-pdf/renderer";
import { and, asc, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDirectClient } from "@/db/direct";
import {
  chambers,
  clients,
  ledgerEntries,
  properties,
  rentCycles,
  tenancies,
  units,
  users,
} from "@/db/schema";
import { ForbiddenError } from "@/lib/rbac";
import { logRentPayment, voidLedgerGroup } from "@/modules/ledger/service";
import { assignTenancy } from "@/modules/tenancies/service";
import { RentReceiptDocument } from "@/pdf/rent-receipt";

const TEST_ADMIN_URL =
  process.env.DATABASE_TEST_URL ||
  "postgresql://postgres:deedly_test_pw@localhost:5433/deedly_test";
const TEST_APP_URL =
  "postgresql://deedly_app:deedly_app_test_pw@localhost:5433/deedly_test";

describe("Fiduciary tenancy & ledger workflows (deedly_app RLS)", () => {
  const admin = createDirectClient(TEST_ADMIN_URL);
  const app = createDirectClient(TEST_APP_URL);

  let userId: string;
  let chamberId: string;
  let clientId: string;
  let unitId: string;
  let tenancyId: string;
  let cycle1Id: string;
  let secondPaymentGroupId: string;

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
    const [u] = await admin.db
      .insert(users)
      .values({
        fullName: "Principal Counsel",
        email: `ledger-${suffix}@deedly.local`,
      })
      .returning();
    userId = u.id;

    const [c] = await admin.db
      .insert(chambers)
      .values({
        name: `Ledger Chambers ${suffix}`,
        slug: `ledger-chambers-${suffix}`,
        email: `chambers-${suffix}@deedly.local`,
        defaultCommissionBps: 1000, // 10%
      })
      .returning();
    chamberId = c.id;

    await withTestChamber(async (tx) => {
      const [cl] = await tx
        .insert(clients)
        .values({
          chamberId,
          clientType: "INDIVIDUAL",
          fullName: "Chief Adewale",
          phone: "+2348035550101",
        })
        .returning();
      clientId = cl.id;

      const [prop] = await tx
        .insert(properties)
        .values({
          chamberId,
          clientId,
          title: "Adewale Terrace",
          propertyType: "DUPLEX",
          addressLine: "12 Admiralty Way",
          city: "Lekki",
          state: "Lagos",
        })
        .returning();

      const [unit] = await tx
        .insert(units)
        .values({
          chamberId,
          propertyId: prop.id,
          unitLabel: "Main Premises",
          unitCategory: "RESIDENTIAL",
          currency: "NGN",
          targetAnnualRentMinor: 250_000_000n,
        })
        .returning();
      unitId = unit.id;
    });
  });

  afterAll(async () => {
    await app.client.end();
    await admin.client.end();
  });

  it("assigns tenancy with isolated caution deposit & agency fee (does not pollute landlord trust)", async () => {
    const assigned = await withTestChamber((tx) =>
      assignTenancy(tx, {
        chamberId,
        actorUserId: userId,
        unitId,
        newTenant: {
          fullName: "Mr. Emeka Nwosu",
          phone: "+2348095550122",
        },
        tenancyType: "YEARLY",
        agreedRentMinor: 250_000_000n, // ₦2,500,000
        cautionDepositMinor: 30_000_000n, // ₦300,000
        cautionDepositCollected: true,
        agencyFeeMinor: 25_000_000n, // ₦250,000
        startDate: "2026-01-01",
      }),
    );

    tenancyId = assigned.tenancyId;
    cycle1Id = assigned.rentCycleId;
    expect(assigned.currentCycleEnd).toBe("2026-12-31");

    // Caution deposit & agency fee MUST NOT appear in LANDLORD_TRUST balance
    expect(await getTrustBalance()).toBe(0n);
  });

  it("accumulates partial payment without advancing lease & honors idempotency", async () => {
    const idemKey = `pay-part-1-${crypto.randomUUID()}`;
    const first = await withTestChamber((tx) =>
      logRentPayment(tx, {
        chamberId,
        actorUserId: userId,
        tenancyId,
        rentCycleId: cycle1Id,
        amountPaidMinor: 150_000_000n, // ₦1,500,000 of ₦2,500,000
        paymentMethod: "BANK_TRANSFER",
        transactionDate: "2026-01-10",
        idempotencyKey: idemKey,
      }),
    );

    expect(first.idempotentReplay).toBe(false);
    expect(first.receiptNumber).toBe("RCP-2026-0001");
    expect(first.managementFeeMinor).toBe(15_000_000n); // 10%
    expect(first.netLandlordMinor).toBe(135_000_000n);
    expect(first.cycleStatus).toBe("PARTIALLY_PAID");
    expect(first.cycleAdvanced).toBe(false);

    // Replay same idempotencyKey -> returns exact existing receipt, zero duplicate rows
    const replay = await withTestChamber((tx) =>
      logRentPayment(tx, {
        chamberId,
        actorUserId: userId,
        tenancyId,
        rentCycleId: cycle1Id,
        amountPaidMinor: 150_000_000n,
        paymentMethod: "BANK_TRANSFER",
        transactionDate: "2026-01-10",
        idempotencyKey: idemKey,
      }),
    );
    expect(replay.idempotentReplay).toBe(true);
    expect(replay.receiptNumber).toBe("RCP-2026-0001");
    expect(replay.receiptEntryId).toBe(first.receiptEntryId);

    // Lease end MUST NOT have advanced yet
    const [tRow] = await withTestChamber((tx) =>
      tx.select().from(tenancies).where(eq(tenancies.id, tenancyId)),
    );
    expect(tRow.currentCycleEnd).toBe("2026-12-31");
    expect(await getTrustBalance()).toBe(135_000_000n);
  });

  it("advances lease cycle & opens cycle #2 when remaining balance is paid", async () => {
    const second = await withTestChamber((tx) =>
      logRentPayment(tx, {
        chamberId,
        actorUserId: userId,
        tenancyId,
        rentCycleId: cycle1Id,
        amountPaidMinor: 100_000_000n, // remaining ₦1,000,000
        paymentMethod: "BANK_TRANSFER",
        transactionDate: "2026-02-01",
        idempotencyKey: `pay-part-2-${crypto.randomUUID()}`,
      }),
    );

    secondPaymentGroupId = second.transactionGroupId;
    expect(second.receiptNumber).toBe("RCP-2026-0002");
    expect(second.managementFeeMinor).toBe(10_000_000n);
    expect(second.cycleStatus).toBe("PAID");
    expect(second.cycleAdvanced).toBe(true);

    // Tenancy advanced to 2027-01-01 .. 2027-12-31 and cycle #2 created
    const [tRow, cycles] = await withTestChamber(async (tx) => {
      const [t] = await tx.select().from(tenancies).where(eq(tenancies.id, tenancyId));
      const c = await tx
        .select()
        .from(rentCycles)
        .where(eq(rentCycles.tenancyId, tenancyId))
        .orderBy(asc(rentCycles.cycleNumber));
      return [t, c] as const;
    });

    expect(tRow.currentCycleStart).toBe("2027-01-01");
    expect(tRow.currentCycleEnd).toBe("2027-12-31");
    expect(cycles).toHaveLength(2);
    expect(cycles[0].status).toBe("PAID");
    expect(cycles[1].status).toBe("OPEN");
    expect(cycles[1].periodStart).toBe("2027-01-01");

    // Exact net trust balance: ₦2.5M - ₦250k fee = ₦2,250,000
    expect(await getTrustBalance()).toBe(225_000_000n);
  });

  it("enforces PRINCIPAL-only coupled void/reversal and blocks double-voiding", async () => {
    // CLERK and ASSOCIATE must be rejected
    await expect(
      withTestChamber((tx) =>
        voidLedgerGroup(tx, {
          chamberId,
          actorUserId: userId,
          role: "CLERK",
          transactionGroupId: secondPaymentGroupId,
          reason: "Duplicate entry",
        }),
      ),
    ).rejects.toThrow(ForbiddenError);

    // PRINCIPAL voids the ₦1M payment + its coupled ₦100k fee atomically
    const voided = await withTestChamber((tx) =>
      voidLedgerGroup(tx, {
        chamberId,
        actorUserId: userId,
        role: "PRINCIPAL",
        transactionGroupId: secondPaymentGroupId,
        reason: "Bank transfer reversed by sender bank",
      }),
    );
    expect(voided.reversedCount).toBe(2);

    // Double-void must be rejected
    await expect(
      withTestChamber((tx) =>
        voidLedgerGroup(tx, {
          chamberId,
          actorUserId: userId,
          role: "PRINCIPAL",
          transactionGroupId: secondPaymentGroupId,
          reason: "Second void attempt",
        }),
      ),
    ).rejects.toThrow(/already been voided/i);

    // Cycle #1 reverts to PARTIALLY_PAID & trust balance returns to ₦1,350,000
    const [cycle1] = await withTestChamber((tx) =>
      tx
        .select()
        .from(rentCycles)
        .where(and(eq(rentCycles.id, cycle1Id), eq(rentCycles.chamberId, chamberId))),
    );
    expect(cycle1.status).toBe("PARTIALLY_PAID");
    expect(await getTrustBalance()).toBe(135_000_000n);

    // Verify reversal rows exist in append-only ledger_entries
    const reversals = await withTestChamber((tx) =>
      tx
        .select()
        .from(ledgerEntries)
        .where(
          and(
            eq(ledgerEntries.transactionGroupId, secondPaymentGroupId),
            eq(ledgerEntries.entryType, "VOID_REVERSAL"),
          ),
        ),
    );
    expect(reversals).toHaveLength(2);
  });

  it("renders a valid serialized PDF rent receipt buffer", async () => {
    const buffer = await renderToBuffer(
      RentReceiptDocument({
        chamber: {
          name: "Adebayo & Co. Legal Practitioners",
          rcNumber: "BN-2948102",
          email: "info@adebayo.example.ng",
          address: "Victoria Island, Lagos",
        },
        receiptNumber: "RCP-2026-0001",
        transactionDate: "2026-01-10",
        tenantName: "Mr. Emeka Nwosu",
        landlordName: "Chief Adewale",
        propertyTitle: "Adewale Terrace",
        propertyAddress: "12 Admiralty Way, Lekki, Lagos",
        unitLabel: "Main Premises",
        periodStart: "2026-01-01",
        periodEnd: "2026-12-31",
        paymentMethod: "BANK_TRANSFER",
        bankReference: "NIP-000123",
        amountFormatted: "₦1,500,000.00",
        amountInWords: "One Million Five Hundred Thousand Naira Only",
        description: "Part-payment for annual rent",
        recordedByName: "Principal Counsel",
      }),
    );

    expect(buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(buffer.byteLength).toBeGreaterThan(1000);
  });
});
