import "dotenv/config";
import { sql } from "drizzle-orm";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDirectClient } from "@/db/direct";
import {
  auditLogs,
  chambers,
  clients,
  ledgerEntries,
  properties,
  tenancies,
  tenants,
  units,
  users,
} from "@/db/schema";

const TEST_ADMIN_URL =
  process.env.DATABASE_TEST_URL ||
  "postgresql://postgres:deedly_test_pw@localhost:5433/deedly_test";
const TEST_APP_URL =
  "postgresql://deedly_app:deedly_app_test_pw@localhost:5433/deedly_test";

describe("PostgreSQL RLS isolation, composite FKs & append-only immutability", () => {
  const admin = createDirectClient(TEST_ADMIN_URL);
  const appSql = postgres(TEST_APP_URL, { prepare: false, max: 3 });

  let userId: string;
  let chamberAId: string;
  let chamberBId: string;
  let clientAId: string;
  let clientBId: string;
  let propAId: string;
  let propBId: string;
  let unitAId: string;
  let tenantAId: string;
  let tenantA2Id: string;
  let ledgerAId: string;
  let auditAId: string;

  beforeAll(async () => {
    const suffix = crypto.randomUUID().slice(0, 8);
    const [u] = await admin.db
      .insert(users)
      .values({
        fullName: "Test Counsel",
        email: `test-${suffix}@deedly.local`,
      })
      .returning();
    userId = u.id;

    const [cA, cB] = await admin.db
      .insert(chambers)
      .values([
        {
          name: `Chamber A ${suffix}`,
          slug: `chamber-a-${suffix}`,
          email: `a-${suffix}@deedly.local`,
        },
        {
          name: `Chamber B ${suffix}`,
          slug: `chamber-b-${suffix}`,
          email: `b-${suffix}@deedly.local`,
        },
      ])
      .returning();
    chamberAId = cA.id;
    chamberBId = cB.id;

    // Seed data for Chamber A and Chamber B inside RLS context
    await admin.db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT set_config('app.current_chamber_id', ${chamberAId}, true)`,
      );
      const [clA] = await tx
        .insert(clients)
        .values({
          chamberId: chamberAId,
          clientType: "INDIVIDUAL",
          fullName: "Landlord A",
          phone: "+2348000000001",
        })
        .returning();
      clientAId = clA.id;

      const [pA] = await tx
        .insert(properties)
        .values({
          chamberId: chamberAId,
          clientId: clientAId,
          title: "Property A",
          propertyType: "DUPLEX",
          addressLine: "1 Victoria Island",
          city: "Lagos",
          state: "Lagos",
        })
        .returning();
      propAId = pA.id;

      const [uA] = await tx
        .insert(units)
        .values({
          chamberId: chamberAId,
          propertyId: propAId,
          unitLabel: "Main Premises",
          unitCategory: "RESIDENTIAL",
        })
        .returning();
      unitAId = uA.id;

      const [t1, t2] = await tx
        .insert(tenants)
        .values([
          {
            chamberId: chamberAId,
            fullName: "Tenant One",
            phone: "+2348000000011",
          },
          {
            chamberId: chamberAId,
            fullName: "Tenant Two",
            phone: "+2348000000012",
          },
        ])
        .returning();
      tenantAId = t1.id;
      tenantA2Id = t2.id;

      const [lA] = await tx
        .insert(ledgerEntries)
        .values({
          chamberId: chamberAId,
          clientId: clientAId,
          propertyId: propAId,
          unitId: unitAId,
          fundBucket: "LANDLORD_TRUST",
          entryType: "RENT_PAYMENT",
          direction: "CREDIT",
          currency: "NGN",
          amountMinor: 100_000_000n,
          description: "Annual rent",
          recordedBy: userId,
        })
        .returning();
      ledgerAId = lA.id;

      const [aA] = await tx
        .insert(auditLogs)
        .values({
          chamberId: chamberAId,
          actorUserId: userId,
          action: "TEST_CREATED",
          targetTable: "clients",
          targetId: clientAId,
          metadata: {},
        })
        .returning();
      auditAId = aA.id;
    });

    await admin.db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT set_config('app.current_chamber_id', ${chamberBId}, true)`,
      );
      const [clB] = await tx
        .insert(clients)
        .values({
          chamberId: chamberBId,
          clientType: "CORPORATE",
          fullName: "Landlord B Secret",
          phone: "+2348000000002",
        })
        .returning();
      clientBId = clB.id;

      const [pB] = await tx
        .insert(properties)
        .values({
          chamberId: chamberBId,
          clientId: clientBId,
          title: "Property B Secret",
          propertyType: "DUPLEX",
          addressLine: "2 Ikoyi",
          city: "Lagos",
          state: "Lagos",
        })
        .returning();
      propBId = pB.id;
    });
  });

  afterAll(async () => {
    await appSql.end();
    await admin.client.end();
  });

  it("strictly isolates tenants under deedly_app (NOBYPASSRLS) even on unfiltered SELECT", async () => {
    const visibleClients = await appSql.begin(async (tx) => {
      await tx`SELECT set_config('app.current_chamber_id', ${chamberAId}, true)`;
      return tx<{ id: string; chamber_id: string }[]>`SELECT id, chamber_id FROM clients`;
    });

    expect(visibleClients.length).toBeGreaterThan(0);
    expect(visibleClients.every((r) => r.chamber_id === chamberAId)).toBe(true);
    expect(visibleClients.some((r) => r.id === clientBId)).toBe(false);

    const visibleProps = await appSql.begin(async (tx) => {
      await tx`SELECT set_config('app.current_chamber_id', ${chamberAId}, true)`;
      return tx<{ id: string }[]>`SELECT id FROM properties`;
    });
    expect(visibleProps.some((r) => r.id === propBId)).toBe(false);

    // Security regression (H-1): fiduciary views enforce RLS via security_invoker = true
    // even on unfiltered SELECT without a WHERE chamber_id clause
    const visibleBalances = await appSql.begin(async (tx) => {
      await tx`SELECT set_config('app.current_chamber_id', ${chamberBId}, true)`;
      return tx<{ chamber_id: string }[]>`SELECT chamber_id FROM v_client_trust_balances`;
    });
    expect(visibleBalances.every((r) => r.chamber_id === chamberBId)).toBe(true);
    expect(visibleBalances.some((r) => r.chamber_id === chamberAId)).toBe(false);

    const visibleUrgency = await appSql.begin(async (tx) => {
      await tx`SELECT set_config('app.current_chamber_id', ${chamberBId}, true)`;
      return tx<{ chamber_id: string }[]>`SELECT chamber_id FROM v_tenancy_urgency`;
    });
    expect(visibleUrgency.every((r) => r.chamber_id === chamberBId)).toBe(true);
    expect(visibleUrgency.some((r) => r.chamber_id === chamberAId)).toBe(false);
  });

  it("blocks cross-tenant writes under RLS WITH CHECK", async () => {
    await expect(
      appSql.begin(async (tx) => {
        await tx`SELECT set_config('app.current_chamber_id', ${chamberAId}, true)`;
        await tx`
          INSERT INTO clients (chamber_id, client_type, full_name, phone)
          VALUES (${chamberBId}::uuid, 'INDIVIDUAL', 'Injected', '+2348000000999')
        `;
      }),
    ).rejects.toThrow();
  });

  it("rejects cross-chamber composite foreign keys at the database level", async () => {
    await expect(
      appSql.begin(async (tx) => {
        await tx`SELECT set_config('app.current_chamber_id', ${chamberAId}, true)`;
        await tx`
          INSERT INTO properties (chamber_id, client_id, title, property_type, address_line, city, state)
          VALUES (${chamberAId}::uuid, ${clientBId}::uuid, 'Cross-tenant leak', 'DUPLEX', 'X', 'Lagos', 'Lagos')
        `;
      }),
    ).rejects.toThrow();
  });

  it("enforces append-only immutability triggers on ledger_entries and audit_logs", async () => {
    const getPgErrorMessage = async (promise: Promise<unknown>) => {
      try {
        await promise;
        return null;
      } catch (err) {
        const e = err as { message?: string; cause?: { message?: string } };
        return e.cause?.message ?? e.message ?? "";
      }
    };

    expect(
      await getPgErrorMessage(
        admin.db.execute(
          sql`UPDATE ledger_entries SET amount_minor = 1 WHERE id = ${ledgerAId}::uuid`,
        ),
      ),
    ).toMatch(/strictly append-only/i);

    expect(
      await getPgErrorMessage(
        admin.db.execute(
          sql`DELETE FROM ledger_entries WHERE id = ${ledgerAId}::uuid`,
        ),
      ),
    ).toMatch(/strictly append-only/i);

    expect(
      await getPgErrorMessage(
        admin.db.execute(
          sql`UPDATE audit_logs SET action = 'TAMPERED' WHERE id = ${auditAId}::uuid`,
        ),
      ),
    ).toMatch(/strictly append-only/i);

    expect(
      await getPgErrorMessage(
        admin.db.execute(
          sql`DELETE FROM audit_logs WHERE id = ${auditAId}::uuid`,
        ),
      ),
    ).toMatch(/strictly append-only/i);
  });

  it("prevents overlapping live tenancies on the same unit via partial unique index", async () => {
    await admin.db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT set_config('app.current_chamber_id', ${chamberAId}, true)`,
      );
      await tx.insert(tenancies).values({
        chamberId: chamberAId,
        unitId: unitAId,
        tenantId: tenantAId,
        tenancyType: "YEARLY",
        noticePeriodValue: 6,
        noticePeriodUnit: "MONTHS",
        agreedRentMinor: 350_000_000n,
        startDate: "2026-01-01",
        currentCycleStart: "2026-01-01",
        currentCycleEnd: "2026-12-31",
        status: "ACTIVE",
      });
    });

    // Second live tenancy on same unit MUST fail via idx_one_live_tenancy_per_unit
    let overlapErr = "";
    try {
      await admin.db.transaction(async (tx) => {
        await tx.execute(
          sql`SELECT set_config('app.current_chamber_id', ${chamberAId}, true)`,
        );
        await tx.insert(tenancies).values({
          chamberId: chamberAId,
          unitId: unitAId,
          tenantId: tenantA2Id,
          tenancyType: "YEARLY",
          noticePeriodValue: 6,
          noticePeriodUnit: "MONTHS",
          agreedRentMinor: 400_000_000n,
          startDate: "2026-02-01",
          currentCycleStart: "2026-02-01",
          currentCycleEnd: "2027-01-31",
          status: "ACTIVE",
        });
      });
    } catch (err) {
      const e = err as { message?: string; cause?: { message?: string } };
      overlapErr = e.cause?.message ?? e.message ?? "";
    }
    expect(overlapErr).toMatch(/idx_one_live_tenancy_per_unit|unique/i);

    // Historical TERMINATED tenancy on same unit IS allowed
    await expect(
      admin.db.transaction(async (tx) => {
        await tx.execute(
          sql`SELECT set_config('app.current_chamber_id', ${chamberAId}, true)`,
        );
        await tx.insert(tenancies).values({
          chamberId: chamberAId,
          unitId: unitAId,
          tenantId: tenantA2Id,
          tenancyType: "YEARLY",
          noticePeriodValue: 6,
          noticePeriodUnit: "MONTHS",
          agreedRentMinor: 300_000_000n,
          startDate: "2025-01-01",
          currentCycleStart: "2025-01-01",
          currentCycleEnd: "2025-12-31",
          status: "TERMINATED",
        });
      }),
    ).resolves.toBeUndefined();
  });
});
