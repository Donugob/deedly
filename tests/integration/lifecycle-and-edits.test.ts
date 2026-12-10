import "dotenv/config";
import { and, eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDirectClient } from "@/db/direct";
import {
  chamberMemberships,
  chambers,
  clients,
  properties,
  rentCycles,
  tenancies,
  tenants,
  units,
  users,
} from "@/db/schema";
import { assignTenancy } from "@/modules/tenancies/service";

const TEST_ADMIN_URL =
  process.env.DATABASE_TEST_URL ||
  "postgresql://postgres:deedly_test_pw@localhost:5433/deedly_test";
const TEST_APP_URL =
  "postgresql://deedly_app:deedly_app_test_pw@localhost:5433/deedly_test";

describe("Property/Unit edits, Tenancy move-out & RLS isolation (deedly_app RLS)", () => {
  const admin = createDirectClient(TEST_ADMIN_URL);
  const app = createDirectClient(TEST_APP_URL);

  let userId: string;
  let chamberAId: string;
  let chamberBId: string;
  let clientAId: string;
  let propertyAId: string;
  let unit1Id: string;
  let unit2Id: string;

  async function withTestChamber<T>(
    cid: string,
    fn: (
      tx: Parameters<Parameters<typeof app.db.transaction>[0]>[0],
    ) => Promise<T>,
  ): Promise<T> {
    return app.db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT set_config('app.current_chamber_id', ${cid}, true)`,
      );
      return fn(tx);
    });
  }

  beforeAll(async () => {
    const suffix = crypto.randomUUID().slice(0, 8);
    const [u] = await admin.db
      .insert(users)
      .values({
        fullName: "Lifecycle Counsel",
        email: `lifecycle-${suffix}@deedly.local`,
      })
      .returning();
    userId = u.id;

    const [chA, chB] = await admin.db
      .insert(chambers)
      .values([
        {
          name: `Lifecycle Chamber A ${suffix}`,
          slug: `lifecycle-a-${suffix}`,
          email: `lc-a-${suffix}@deedly.local`,
        },
        {
          name: `Lifecycle Chamber B ${suffix}`,
          slug: `lifecycle-b-${suffix}`,
          email: `lc-b-${suffix}@deedly.local`,
        },
      ])
      .returning();
    chamberAId = chA.id;
    chamberBId = chB.id;

    await admin.db.insert(chamberMemberships).values([
      { chamberId: chamberAId, userId, role: "PRINCIPAL" },
      { chamberId: chamberBId, userId, role: "PRINCIPAL" },
    ]);

    await withTestChamber(chamberAId, async (tx) => {
      const [c] = await tx
        .insert(clients)
        .values({
          chamberId: chamberAId,
          clientType: "INDIVIDUAL",
          fullName: "Chief Adeyemi",
          phone: "+2348030001111",
        })
        .returning();
      clientAId = c.id;

      const [p] = await tx
        .insert(properties)
        .values({
          chamberId: chamberAId,
          clientId: clientAId,
          title: "Adeyemi Court",
          propertyType: "BLOCK_OF_FLATS",
          addressLine: "14 Admiralty Way",
          city: "Lekki",
          state: "Lagos",
        })
        .returning();
      propertyAId = p.id;

      const [u1, u2] = await tx
        .insert(units)
        .values([
          {
            chamberId: chamberAId,
            propertyId: propertyAId,
            unitLabel: "Flat 1A",
            unitCategory: "RESIDENTIAL",
            targetAnnualRentMinor: 300000000n,
          },
          {
            chamberId: chamberAId,
            propertyId: propertyAId,
            unitLabel: "Flat 1B",
            unitCategory: "RESIDENTIAL",
            targetAnnualRentMinor: 300000000n,
          },
        ])
        .returning();
      unit1Id = u1.id;
      unit2Id = u2.id;
    });
  });

  afterAll(async () => {
    await admin.client.end();
    await app.client.end();
  });

  it("updates property & unit details and rejects duplicate unit labels", async () => {
    await withTestChamber(chamberAId, async (tx) => {
      const [updatedProp] = await tx
        .update(properties)
        .set({
          title: "Adeyemi Court (Phase 1)",
          surveyPlanNumber: "LS/D/LA9901",
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(properties.id, propertyAId),
            eq(properties.chamberId, chamberAId),
          ),
        )
        .returning();
      expect(updatedProp.title).toBe("Adeyemi Court (Phase 1)");
      expect(updatedProp.surveyPlanNumber).toBe("LS/D/LA9901");

      const [updatedUnit] = await tx
        .update(units)
        .set({
          unitLabel: "Flat 1A-Pent",
          targetAnnualRentMinor: 350000000n,
          updatedAt: new Date(),
        })
        .where(and(eq(units.id, unit1Id), eq(units.chamberId, chamberAId)))
        .returning();
      expect(updatedUnit.unitLabel).toBe("Flat 1A-Pent");
      expect(updatedUnit.targetAnnualRentMinor).toBe(350000000n);
    });

    // Attempting to rename unit2 to match unit1's label violates uq_units_property_label
    await expect(
      withTestChamber(chamberAId, async (tx) => {
        await tx
          .update(units)
          .set({ unitLabel: "Flat 1A-Pent" })
          .where(and(eq(units.id, unit2Id), eq(units.chamberId, chamberAId)));
      }),
    ).rejects.toThrow();
  });

  it("terminates a tenancy and immediately frees the unit for a new tenant under idx_one_live_tenancy_per_unit", async () => {
    const first = await withTestChamber(chamberAId, (tx) =>
      assignTenancy(tx, {
        chamberId: chamberAId,
        actorUserId: userId,
        unitId: unit1Id,
        newTenant: {
          fullName: "First Tenant",
          phone: "+2348031112222",
        },
        tenancyType: "YEARLY",
        agreedRentMinor: 350000000n,
        startDate: "2026-01-01",
      }),
    );

    // Cross-chamber RLS: Chamber B cannot update or terminate Chamber A's tenancy
    const crossUpdate = await withTestChamber(chamberBId, async (tx) => {
      return tx
        .update(tenancies)
        .set({ status: "TERMINATED" })
        .where(eq(tenancies.id, first.tenancyId))
        .returning();
    });
    expect(crossUpdate).toHaveLength(0);

    // Update tenant phone & agreed rent (syncing open cycle with 0 payments)
    await withTestChamber(chamberAId, async (tx) => {
      const [tRow] = await tx
        .select()
        .from(tenancies)
        .where(eq(tenancies.id, first.tenancyId));
      await tx
        .update(tenants)
        .set({ phone: "+2348099998888" })
        .where(eq(tenants.id, tRow.tenantId));
      await tx
        .update(tenancies)
        .set({ agreedRentMinor: 400000000n })
        .where(eq(tenancies.id, first.tenancyId));
      await tx
        .update(rentCycles)
        .set({ rentDueMinor: 400000000n })
        .where(
          and(
            eq(rentCycles.tenancyId, first.tenancyId),
            eq(rentCycles.status, "OPEN"),
          ),
        );
    });

    // Terminate the first tenancy
    await withTestChamber(chamberAId, async (tx) => {
      await tx
        .update(tenancies)
        .set({ status: "TERMINATED" })
        .where(
          and(
            eq(tenancies.id, first.tenancyId),
            eq(tenancies.chamberId, chamberAId),
          ),
        );
      await tx
        .update(rentCycles)
        .set({ status: "TERMINATED" })
        .where(
          and(
            eq(rentCycles.tenancyId, first.tenancyId),
            inArray(rentCycles.status, ["OPEN", "PARTIALLY_PAID"]),
          ),
        );
    });

    // Immediately assign a brand-new tenant to the same unit — succeeds cleanly!
    const second = await withTestChamber(chamberAId, (tx) =>
      assignTenancy(tx, {
        chamberId: chamberAId,
        actorUserId: userId,
        unitId: unit1Id,
        newTenant: {
          fullName: "Second Tenant",
          phone: "+2348033334444",
        },
        tenancyType: "YEARLY",
        agreedRentMinor: 400000000n,
        startDate: "2026-06-01",
      }),
    );

    expect(second.tenancyId).toBeTruthy();
    expect(second.tenancyId).not.toBe(first.tenancyId);
  });
});
