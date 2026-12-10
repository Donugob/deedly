import "dotenv/config";
import { and, count, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { ChamberTx } from "@/db";
import { createDirectClient } from "@/db/direct";
import * as schema from "@/db/schema";
import {
  getChamberSampleState,
  loadSamplePortfolio,
  purgeSamplePortfolio,
} from "@/modules/demo/service";
import { logRentPayment, voidLedgerGroup } from "@/modules/ledger/service";
import { createRemittanceDraft } from "@/modules/remittances/service";
import { assignTenancy } from "@/modules/tenancies/service";

const TEST_APP_URL =
  "postgresql://deedly_app:deedly_app_test_pw@localhost:5433/deedly_test";

describe("Sample portfolio full purge, real-data isolation & one-time lifecycle (deedly_app RLS)", () => {
  const app = createDirectClient(TEST_APP_URL);
  let userId = "";
  let mixedChamberId = "";
  let pureSampleChamberId = "";

  async function withChamber<T>(
    chamberId: string,
    fn: (tx: ChamberTx) => Promise<T>,
  ): Promise<T> {
    return app.db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT set_config('app.current_chamber_id', ${chamberId}, true)`,
      );
      return fn(tx as unknown as ChamberTx);
    });
  }

  beforeAll(async () => {
    const unique = crypto.randomUUID().slice(0, 8);
    const [user] = await app.db
      .insert(schema.users)
      .values({
        fullName: "Sample Purge Tester",
        email: `sample-purge-${unique}@deedly.local`,
        emailVerified: true,
      })
      .returning();
    userId = user.id;

    const [c1] = await app.db
      .insert(schema.chambers)
      .values({
        name: `Mixed Sample Chamber ${unique}`,
        slug: `mixed-sample-${unique}`,
        email: `mixed-${unique}@deedly.local`,
      })
      .returning();
    mixedChamberId = c1.id;

    const [c2] = await app.db
      .insert(schema.chambers)
      .values({
        name: `Pure Sample Chamber ${unique}`,
        slug: `pure-sample-${unique}`,
        email: `pure-${unique}@deedly.local`,
      })
      .returning();
    pureSampleChamberId = c2.id;

    await app.db.insert(schema.chamberMemberships).values([
      { chamberId: mixedChamberId, userId, role: "PRINCIPAL" },
      { chamberId: pureSampleChamberId, userId, role: "PRINCIPAL" },
    ]);
  });

  afterAll(async () => {
    await app.client.end();
  });

  it("purges all sample records AND user-created sample payments/reversals/remittances/documents while keeping real data 100% intact", async () => {
    // 1. Fresh chamber can load sample data
    const initialState = await withChamber(mixedChamberId, (tx) =>
      getChamberSampleState(tx, mixedChamberId),
    );
    expect(initialState).toEqual({
      hasSampleData: false,
      hasUsedSampleData: false,
      hasRealData: false,
      canLoadSample: true,
    });

    // 2. Load sample portfolio
    const { sampleClientId } = await withChamber(mixedChamberId, (tx) =>
      loadSamplePortfolio(tx, {
        chamberId: mixedChamberId,
        actorUserId: userId,
        defaultCurrency: "NGN",
      }),
    );

    // 3. Log sample rent payments (including a voided payment), remittance, and document on sample data
    await withChamber(mixedChamberId, async (tx) => {
      const sampleProps = await tx
        .select({ id: schema.properties.id })
        .from(schema.properties)
        .where(eq(schema.properties.clientId, sampleClientId));
      const samplePropertyId = sampleProps[0].id;

      const sampleUnits = await tx
        .select({ id: schema.units.id })
        .from(schema.units)
        .where(eq(schema.units.propertyId, samplePropertyId));
      const sampleUnitIds = sampleUnits.map((u) => u.id);

      const sampleTenancies = await tx
        .select({ id: schema.tenancies.id })
        .from(schema.tenancies)
        .where(eq(schema.tenancies.chamberId, mixedChamberId));
      expect(sampleTenancies.length).toBeGreaterThanOrEqual(2);

      // Log 2 payments on sample tenancy 1 & 2, then void payment 2 so reversal_of_entry_id FK is exercised
      const p1 = await logRentPayment(tx, {
        chamberId: mixedChamberId,
        actorUserId: userId,
        tenancyId: sampleTenancies[0].id,
        amountPaidMinor: 350000000n,
        paymentMethod: "BANK_TRANSFER",
        bankReference: "SAMPLE-TRF-001",
        idempotencyKey: `sample-p1-${crypto.randomUUID()}`,
      });

      const p2 = await logRentPayment(tx, {
        chamberId: mixedChamberId,
        actorUserId: userId,
        tenancyId: sampleTenancies[1].id,
        amountPaidMinor: 100000000n,
        paymentMethod: "BANK_TRANSFER",
        bankReference: "SAMPLE-TRF-002",
        idempotencyKey: `sample-p2-${crypto.randomUUID()}`,
      });

      await voidLedgerGroup(tx, {
        chamberId: mixedChamberId,
        actorUserId: userId,
        role: "PRINCIPAL",
        transactionGroupId: p2.transactionGroupId,
        reason: "Testing void on sample payment",
      });

      // Prepare a sample remittance draft bundling p1
      const rem = await createRemittanceDraft(tx, {
        chamberId: mixedChamberId,
        actorUserId: userId,
        role: "PRINCIPAL",
        clientId: sampleClientId,
        currency: "NGN",
        ledgerEntryIds: [p1.receiptEntryId],
        notes: "Sample test remittance",
      });

      // Upload a document attached to the sample property + sample remittance
      await tx.insert(schema.documents).values({
        chamberId: mixedChamberId,
        clientId: sampleClientId,
        propertyId: samplePropertyId,
        unitId: sampleUnitIds[0],
        tenancyId: sampleTenancies[0].id,
        remittanceId: rem.id,
        documentCategory: "TITLE_DEED",
        fileName: "sample-c-of-o.pdf",
        storageKey: `/deedly/${mixedChamberId}/sample-c-of-o.pdf`,
        mimeType: "application/pdf",
        fileSizeBytes: 12345n,
        uploadedBy: userId,
      });
    });

    // 4. Simultaneously create REAL landlord, property, unit, tenancy, rent payment & document
    let realClientId = "";
    let realPropertyId = "";
    let realTenancyId = "";
    let realRentEntryId = "";

    await withChamber(mixedChamberId, async (tx) => {
      const [realClient] = await tx
        .insert(schema.clients)
        .values({
          chamberId: mixedChamberId,
          clientType: "INDIVIDUAL",
          fullName: "Chief Real Okonkwo",
          phone: "+234 803 111 2222",
          email: "okonkwo@realclient.ng",
          preferredCurrency: "NGN",
        })
        .returning();
      realClientId = realClient.id;

      const [realProp] = await tx
        .insert(schema.properties)
        .values({
          chamberId: mixedChamberId,
          clientId: realClientId,
          title: "Okonkwo Plaza",
          propertyType: "COMMERCIAL_PLAZA",
          addressLine: "10 Broad Street, Lagos Island",
          city: "Lagos",
          state: "Lagos",
        })
        .returning();
      realPropertyId = realProp.id;

      const [realUnit] = await tx
        .insert(schema.units)
        .values({
          chamberId: mixedChamberId,
          propertyId: realPropertyId,
          unitLabel: "Suite 1",
          unitCategory: "COMMERCIAL",
          currency: "NGN",
          targetAnnualRentMinor: 500000000n,
        })
        .returning();

      const assigned = await assignTenancy(tx, {
        chamberId: mixedChamberId,
        actorUserId: userId,
        unitId: realUnit.id,
        newTenant: {
          fullName: "Acme Legal Services Ltd",
          phone: "+234 809 333 4444",
        },
        tenancyType: "YEARLY",
        agreedRentMinor: 500000000n,
        serviceChargeMinor: 0n,
        cautionDepositMinor: 0n,
        agencyFeeMinor: 0n,
        legalFeeMinor: 0n,
        cautionDepositCollected: false,
        serviceChargeCollected: false,
        startDate: "2026-01-01",
      });
      realTenancyId = assigned.tenancyId;

      const realPayment = await logRentPayment(tx, {
        chamberId: mixedChamberId,
        actorUserId: userId,
        tenancyId: realTenancyId,
        amountPaidMinor: 500000000n,
        paymentMethod: "BANK_TRANSFER",
        bankReference: "REAL-TRF-001",
        idempotencyKey: `real-p1-${crypto.randomUUID()}`,
      });
      realRentEntryId = realPayment.receiptEntryId;

      await tx.insert(schema.documents).values({
        chamberId: mixedChamberId,
        clientId: realClientId,
        propertyId: realPropertyId,
        documentCategory: "TENANCY_AGREEMENT",
        fileName: "okonkwo-lease.pdf",
        storageKey: `/deedly/${mixedChamberId}/okonkwo-lease.pdf`,
        mimeType: "application/pdf",
        fileSizeBytes: 54321n,
        uploadedBy: userId,
      });
    });

    // 5. Verify state before purge
    const midState = await withChamber(mixedChamberId, (tx) =>
      getChamberSampleState(tx, mixedChamberId),
    );
    expect(midState.hasSampleData).toBe(true);
    expect(midState.hasRealData).toBe(true);
    expect(midState.canLoadSample).toBe(false);

    // 6. Purge sample portfolio
    const purgeResult = await withChamber(mixedChamberId, (tx) =>
      purgeSamplePortfolio(tx, {
        chamberId: mixedChamberId,
        actorUserId: userId,
      }),
    );
    expect(purgeResult.purged).toBe(true);
    expect(purgeResult.counts.clients).toBe(1);
    expect(purgeResult.counts.ledgerEntries).toBeGreaterThan(0);
    expect(purgeResult.counts.remittances).toBe(1);
    expect(purgeResult.counts.documents).toBe(1);

    // 7. Verify ONLY real data remains in every table
    await withChamber(mixedChamberId, async (tx) => {
      const remainingClients = await tx
        .select({ id: schema.clients.id })
        .from(schema.clients)
        .where(eq(schema.clients.chamberId, mixedChamberId));
      expect(remainingClients.map((c) => c.id)).toEqual([realClientId]);

      const remainingProps = await tx
        .select({ id: schema.properties.id })
        .from(schema.properties)
        .where(eq(schema.properties.chamberId, mixedChamberId));
      expect(remainingProps.map((p) => p.id)).toEqual([realPropertyId]);

      const remainingTenancies = await tx
        .select({ id: schema.tenancies.id })
        .from(schema.tenancies)
        .where(eq(schema.tenancies.chamberId, mixedChamberId));
      expect(remainingTenancies.map((t) => t.id)).toEqual([realTenancyId]);

      const remainingTenants = await tx
        .select({ fullName: schema.tenants.fullName })
        .from(schema.tenants)
        .where(eq(schema.tenants.chamberId, mixedChamberId));
      expect(remainingTenants.map((t) => t.fullName)).toEqual([
        "Acme Legal Services Ltd",
      ]);

      const remainingLedger = await tx
        .select({ clientId: schema.ledgerEntries.clientId })
        .from(schema.ledgerEntries)
        .where(eq(schema.ledgerEntries.chamberId, mixedChamberId));
      expect(remainingLedger.length).toBe(2); // RENT_PAYMENT + MANAGEMENT_FEE for real client
      expect(remainingLedger.every((l) => l.clientId === realClientId)).toBe(
        true,
      );

      const remainingRemittances = await tx
        .select({ id: schema.remittances.id })
        .from(schema.remittances)
        .where(eq(schema.remittances.chamberId, mixedChamberId));
      expect(remainingRemittances).toHaveLength(0);

      const remainingDocs = await tx
        .select({ fileName: schema.documents.fileName })
        .from(schema.documents)
        .where(eq(schema.documents.chamberId, mixedChamberId));
      expect(remainingDocs.map((d) => d.fileName)).toEqual([
        "okonkwo-lease.pdf",
      ]);
    });

    // 8. One-time lifecycle: sample can NEVER be loaded again after clear
    const afterState = await withChamber(mixedChamberId, (tx) =>
      getChamberSampleState(tx, mixedChamberId),
    );
    expect(afterState.hasSampleData).toBe(false);
    expect(afterState.hasUsedSampleData).toBe(true);
    expect(afterState.canLoadSample).toBe(false);

    await expect(
      withChamber(mixedChamberId, (tx) =>
        loadSamplePortfolio(tx, {
          chamberId: mixedChamberId,
          actorUserId: userId,
          defaultCurrency: "NGN",
        }),
      ),
    ).rejects.toThrow(/only available once/i);

    // 9. Trigger defense-in-depth: real client ledger_entries CANNOT be deleted
    // even if app.purging_sample_portfolio is manually forced to 'true'
    let deleteErr: unknown = null;
    try {
      await withChamber(mixedChamberId, async (tx) => {
        await tx.execute(
          sql`SELECT set_config('app.purging_sample_portfolio', 'true', true)`,
        );
        await tx
          .delete(schema.ledgerEntries)
          .where(
            and(
              eq(schema.ledgerEntries.chamberId, mixedChamberId),
              eq(schema.ledgerEntries.id, realRentEntryId),
            ),
          );
      });
    } catch (err) {
      deleteErr = err;
    }
    expect(deleteErr).toBeTruthy();
    const pgMsg = String(
      (deleteErr as { cause?: { message?: string }; message?: string })?.cause
        ?.message ??
        (deleteErr as Error)?.message ??
        "",
    );
    expect(pgMsg).toMatch(/strictly append-only/i);
  });

  it("resets receipt/statement sequences to zero when no real data remains and permanently hides Load Sample", async () => {
    await withChamber(pureSampleChamberId, (tx) =>
      loadSamplePortfolio(tx, {
        chamberId: pureSampleChamberId,
        actorUserId: userId,
        defaultCurrency: "NGN",
      }),
    );

    await withChamber(pureSampleChamberId, async (tx) => {
      const [tenancy] = await tx
        .select({ id: schema.tenancies.id })
        .from(schema.tenancies)
        .where(eq(schema.tenancies.chamberId, pureSampleChamberId))
        .limit(1);

      await logRentPayment(tx, {
        chamberId: pureSampleChamberId,
        actorUserId: userId,
        tenancyId: tenancy.id,
        amountPaidMinor: 350000000n,
        paymentMethod: "BANK_TRANSFER",
        idempotencyKey: `pure-sample-p1-${crypto.randomUUID()}`,
      });
    });

    await withChamber(pureSampleChamberId, (tx) =>
      purgeSamplePortfolio(tx, {
        chamberId: pureSampleChamberId,
        actorUserId: userId,
      }),
    );

    await withChamber(pureSampleChamberId, async (tx) => {
      const [[ledgerCnt], [seqCnt]] = await Promise.all([
        tx
          .select({ total: count() })
          .from(schema.ledgerEntries)
          .where(eq(schema.ledgerEntries.chamberId, pureSampleChamberId)),
        tx
          .select({ total: count() })
          .from(schema.chamberSequences)
          .where(eq(schema.chamberSequences.chamberId, pureSampleChamberId)),
      ]);
      expect(ledgerCnt.total).toBe(0);
      expect(seqCnt.total).toBe(0);

      const state = await getChamberSampleState(tx, pureSampleChamberId);
      expect(state.hasSampleData).toBe(false);
      expect(state.hasUsedSampleData).toBe(true);
      expect(state.canLoadSample).toBe(false);
    });
  });

  it("sweeps archived audit-tracked sample clients and blocks deleting real clients renamed with [Sample] prefix", async () => {
    let legacySampleClientId = "";
    await withChamber(mixedChamberId, async (tx) => {
      // Simulate an archived sample client tracked via SAMPLE_PORTFOLIO_LOADED audit log
      const [legacyClient] = await tx
        .insert(schema.clients)
        .values({
          chamberId: mixedChamberId,
          clientType: "INDIVIDUAL",
          fullName: "[Sample] Legacy Archived Landlord",
          phone: "+234 803 555 0199",
          preferredCurrency: "NGN",
          archivedAt: new Date(),
        })
        .returning();
      legacySampleClientId = legacyClient.id;

      await tx.insert(schema.auditLogs).values({
        chamberId: mixedChamberId,
        actorUserId: userId,
        action: "SAMPLE_PORTFOLIO_LOADED",
        targetTable: "clients",
        targetId: legacySampleClientId,
        metadata: { name: legacyClient.fullName },
      });

      const [legacyProp] = await tx
        .insert(schema.properties)
        .values({
          chamberId: mixedChamberId,
          clientId: legacySampleClientId,
          title: "[Sample] Legacy Court",
          propertyType: "DUPLEX",
          addressLine: "1 Legacy Way, Lekki",
          city: "Lekki",
          state: "Lagos",
          archivedAt: new Date(),
        })
        .returning();

      await tx.insert(schema.ledgerEntries).values({
        chamberId: mixedChamberId,
        clientId: legacySampleClientId,
        propertyId: legacyProp.id,
        fundBucket: "LANDLORD_TRUST",
        entryType: "RENT_PAYMENT",
        direction: "CREDIT",
        currency: "NGN",
        amountMinor: 250000000n,
        description: "Lingering legacy sample payment",
        recordedBy: userId,
      });
    });

    const before = await withChamber(mixedChamberId, (tx) =>
      getChamberSampleState(tx, mixedChamberId),
    );
    expect(before.hasSampleData).toBe(true);

    const purged = await withChamber(mixedChamberId, (tx) =>
      purgeSamplePortfolio(tx, {
        chamberId: mixedChamberId,
        actorUserId: userId,
      }),
    );
    expect(purged.purged).toBe(true);
    expect(purged.counts.clients).toBe(1);
    expect(purged.counts.ledgerEntries).toBe(1);

    // Security regression (C-2): renaming a real client to start with "[Sample]"
    // must NOT allow purgeSamplePortfolio or the DB trigger to delete real ledger entries!
    await withChamber(mixedChamberId, async (tx) => {
      const [realClient] = await tx
        .select({ id: schema.clients.id })
        .from(schema.clients)
        .where(eq(schema.clients.chamberId, mixedChamberId))
        .limit(1);
      expect(realClient).toBeTruthy();

      await tx
        .update(schema.clients)
        .set({ fullName: "[Sample] Chief Real Okonkwo" })
        .where(eq(schema.clients.id, realClient.id));
    });

    const spoofPurge = await withChamber(mixedChamberId, (tx) =>
      purgeSamplePortfolio(tx, {
        chamberId: mixedChamberId,
        actorUserId: userId,
      }),
    );
    expect(spoofPurge.purged).toBe(false);
    expect(spoofPurge.counts.clients).toBe(0);
    expect(spoofPurge.counts.ledgerEntries).toBe(0);

    let remainingLedgerId = "";
    await withChamber(mixedChamberId, async (tx) => {
      const remainingClients = await tx
        .select({ id: schema.clients.id, fullName: schema.clients.fullName })
        .from(schema.clients)
        .where(eq(schema.clients.chamberId, mixedChamberId));
      expect(remainingClients).toHaveLength(1);

      const remainingLedger = await tx
        .select({ id: schema.ledgerEntries.id })
        .from(schema.ledgerEntries)
        .where(eq(schema.ledgerEntries.chamberId, mixedChamberId));
      expect(remainingLedger).toHaveLength(2);
      remainingLedgerId = remainingLedger[0].id;
    });

    // Even forcing app.purging_sample_portfolio = 'true' cannot delete the renamed real client's ledger entry
    let spoofDeleteErr: unknown = null;
    try {
      await withChamber(mixedChamberId, async (tx) => {
        await tx.execute(
          sql`SELECT set_config('app.purging_sample_portfolio', 'true', true)`,
        );
        await tx
          .delete(schema.ledgerEntries)
          .where(eq(schema.ledgerEntries.id, remainingLedgerId));
      });
    } catch (err) {
      spoofDeleteErr = err;
    }
    expect(spoofDeleteErr).toBeTruthy();
    const spoofPgMsg = String(
      (spoofDeleteErr as { cause?: { message?: string }; message?: string })
        ?.cause?.message ??
        (spoofDeleteErr as Error)?.message ??
        "",
    );
    expect(spoofPgMsg).toMatch(/strictly append-only/i);
  });
});
