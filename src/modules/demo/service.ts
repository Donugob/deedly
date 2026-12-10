import { and, count, eq, ilike, inArray, isNotNull, isNull, notInArray, or, sql } from "drizzle-orm";
import type { ChamberTx } from "@/db";
import {
  auditLogs,
  chamberSequences,
  clients,
  documents,
  ledgerEntries,
  notificationLogs,
  properties,
  remittanceAllocations,
  remittances,
  rentCycles,
  statutoryNotices,
  tenancies,
  tenants,
  units,
} from "@/db/schema";
import { addDays, todayIsoUtc } from "@/lib/dates";
import { assignTenancy } from "@/modules/tenancies/service";

export const SAMPLE_TAG = "[Sample]";

export interface ChamberSampleState {
  hasSampleData: boolean;
  hasUsedSampleData: boolean;
  hasRealData: boolean;
  canLoadSample: boolean;
}

export interface PurgeSampleResult {
  purged: boolean;
  counts: {
    clients: number;
    properties: number;
    units: number;
    tenancies: number;
    tenants: number;
    notices: number;
    ledgerEntries: number;
    remittances: number;
    documents: number;
  };
}

/**
 * Returns all client IDs in `chamberId` that belong to the sample portfolio,
 * tracked exclusively via the immutable `SAMPLE_PORTFOLIO_LOADED` audit log
 * target_id so real clients can never be targeted by renaming them `[Sample]`.
 */
export async function getSampleClientIds(
  tx: ChamberTx,
  chamberId: string,
  options?: { includeArchived?: boolean },
): Promise<string[]> {
  const auditSampleRows = await tx
    .select({ targetId: auditLogs.targetId })
    .from(auditLogs)
    .where(
      and(
        eq(auditLogs.chamberId, chamberId),
        eq(auditLogs.action, "SAMPLE_PORTFOLIO_LOADED"),
        eq(auditLogs.targetTable, "clients"),
      ),
    );

  const candidateIds = Array.from(
    new Set(auditSampleRows.map((r) => r.targetId)),
  );

  if (candidateIds.length === 0) return [];

  const existing = await tx
    .select({ id: clients.id })
    .from(clients)
    .where(
      and(
        eq(clients.chamberId, chamberId),
        ...(options?.includeArchived ? [] : [isNull(clients.archivedAt)]),
        inArray(clients.id, candidateIds),
      ),
    );

  return existing.map((r) => r.id);
}

/**
 * Computes whether sample data is currently active (including any legacy
 * soft-archived sample clients still present in the database), whether the
 * chamber has ever loaded or cleared sample data, whether any real (non-sample)
 * records exist, and whether the one-time "Load sample portfolio" CTA should be
 * offered.
 */
export async function getChamberSampleState(
  tx: ChamberTx,
  chamberId: string,
): Promise<ChamberSampleState> {
  const sampleClientIds = await getSampleClientIds(tx, chamberId, {
    includeArchived: true,
  });
  const hasSampleData = sampleClientIds.length > 0;

  const [[sampleAuditRow], [realClientRow], [realTenantRow]] = await Promise.all([
    tx
      .select({ id: auditLogs.id })
      .from(auditLogs)
      .where(
        and(
          eq(auditLogs.chamberId, chamberId),
          inArray(auditLogs.action, [
            "SAMPLE_PORTFOLIO_LOADED",
            "SAMPLE_PORTFOLIO_CLEARED",
          ]),
        ),
      )
      .limit(1),
    tx
      .select({ id: clients.id })
      .from(clients)
      .where(
        and(
          eq(clients.chamberId, chamberId),
          isNull(clients.archivedAt),
          ...(sampleClientIds.length > 0
            ? [notInArray(clients.id, sampleClientIds)]
            : []),
        ),
      )
      .limit(1),
    tx
      .select({ id: tenants.id })
      .from(tenants)
      .where(
        and(
          eq(tenants.chamberId, chamberId),
          isNull(tenants.archivedAt),
          sql`NOT (${tenants.fullName} ILIKE '%(Sample)%')`,
        ),
      )
      .limit(1),
  ]);

  const hasUsedSampleData = Boolean(sampleAuditRow);
  const hasRealData = Boolean(realClientRow) || Boolean(realTenantRow);
  const canLoadSample = !hasSampleData && !hasUsedSampleData && !hasRealData;

  return {
    hasSampleData,
    hasUsedSampleData,
    hasRealData,
    canLoadSample,
  };
}

/**
 * Seeds a realistic Lagos chamber portfolio once for an empty chamber before any
 * real records are entered.
 */
export async function loadSamplePortfolio(
  tx: ChamberTx,
  input: {
    chamberId: string;
    actorUserId: string;
    defaultCurrency: string;
  },
): Promise<{ sampleClientId: string }> {
  const state = await getChamberSampleState(tx, input.chamberId);
  if (!state.canLoadSample) {
    throw new Error(
      "Sample portfolio is only available once before adding real chamber records.",
    );
  }

  const today = todayIsoUtc();
  const expiringStart = addDays(today, -340); // Expires in ~25 days
  const healthyStart = addDays(today, -90); // ~9 months remaining

  const [sampleClient] = await tx
    .insert(clients)
    .values({
      chamberId: input.chamberId,
      clientType: "INDIVIDUAL",
      fullName: `${SAMPLE_TAG} Chief Adeyemi Properties`,
      phone: "+234 803 555 0101",
      email: "adeyemi.sample@example.ng",
      preferredCurrency: input.defaultCurrency,
      bankName: "Zenith Bank",
      accountNumber: "2001234567",
      accountName: "Adeyemi Properties Trust",
      notes: "Sample landlord record — safe to clear at any time.",
    })
    .returning();

  const [sampleProperty] = await tx
    .insert(properties)
    .values({
      chamberId: input.chamberId,
      clientId: sampleClient.id,
      title: `${SAMPLE_TAG} Adeyemi Court`,
      propertyType: "BLOCK_OF_FLATS",
      addressLine: "Plot 14, Admiralty Way, Lekki Phase 1",
      lga: "Eti-Osa",
      city: "Lekki",
      state: "Lagos",
      titleDocumentType: "Certificate of Occupancy",
      titleRegistrationDetails: "Reg. No. 48/48/2019L",
      notes: "Sample property — safe to clear at any time.",
    })
    .returning();

  const [flat1A, flat1B] = await tx
    .insert(units)
    .values([
      {
        chamberId: input.chamberId,
        propertyId: sampleProperty.id,
        unitLabel: "Flat 1A",
        unitCategory: "RESIDENTIAL",
        currency: input.defaultCurrency,
        targetAnnualRentMinor: 350000000n,
      },
      {
        chamberId: input.chamberId,
        propertyId: sampleProperty.id,
        unitLabel: "Flat 1B",
        unitCategory: "RESIDENTIAL",
        currency: input.defaultCurrency,
        targetAnnualRentMinor: 350000000n,
      },
      {
        chamberId: input.chamberId,
        propertyId: sampleProperty.id,
        unitLabel: "Flat 2A (Vacant)",
        unitCategory: "RESIDENTIAL",
        currency: input.defaultCurrency,
        targetAnnualRentMinor: 400000000n,
      },
    ])
    .returning();

  const tenancy1 = await assignTenancy(tx, {
    chamberId: input.chamberId,
    actorUserId: input.actorUserId,
    unitId: flat1A.id,
    newTenant: {
      fullName: "Mr. Tunde Balogun (Sample)",
      phone: "+234 809 555 0144",
      whatsappPhone: "+234 809 555 0144",
      email: "tunde.sample@example.ng",
      occupationOrBusiness: "Chartered Accountant",
    },
    tenancyType: "YEARLY",
    agreedRentMinor: 350000000n,
    serviceChargeMinor: 0n,
    cautionDepositMinor: 0n,
    agencyFeeMinor: 0n,
    legalFeeMinor: 0n,
    cautionDepositCollected: false,
    serviceChargeCollected: false,
    startDate: expiringStart,
  });

  await assignTenancy(tx, {
    chamberId: input.chamberId,
    actorUserId: input.actorUserId,
    unitId: flat1B.id,
    newTenant: {
      fullName: "Mrs. Ngozi Eze (Sample)",
      phone: "+234 802 555 0188",
      whatsappPhone: "+234 802 555 0188",
      email: "ngozi.sample@example.ng",
      occupationOrBusiness: "Pharmacist",
    },
    tenancyType: "YEARLY",
    agreedRentMinor: 350000000n,
    serviceChargeMinor: 0n,
    cautionDepositMinor: 0n,
    agencyFeeMinor: 0n,
    legalFeeMinor: 0n,
    cautionDepositCollected: false,
    serviceChargeCollected: false,
    startDate: healthyStart,
  });

  await tx.insert(statutoryNotices).values({
    chamberId: input.chamberId,
    tenancyId: tenancy1.tenancyId,
    noticeType: "RENEWAL_DEMAND",
    status: "DRAFT",
    expiresDate: addDays(today, 25),
    landlordInstructionRef: "Sample renewal reminder",
    notes: "Sample draft notice — safe to test PDF or WhatsApp reminder.",
  });

  await tx.insert(auditLogs).values({
    chamberId: input.chamberId,
    actorUserId: input.actorUserId,
    action: "SAMPLE_PORTFOLIO_LOADED",
    targetTable: "clients",
    targetId: sampleClient.id,
    metadata: { name: sampleClient.fullName },
  });

  return { sampleClientId: sampleClient.id };
}

/**
 * Physically purges the sample portfolio AND every dependent record created on
 * top of it (payments, reversals, expenses, remittances, allocations, notices,
 * rent cycles, tenancies, sample-only tenants, documents, notification logs),
 * while leaving all real (non-sample) chamber records 100% untouched.
 */
export async function purgeSamplePortfolio(
  tx: ChamberTx,
  input: {
    chamberId: string;
    actorUserId: string;
  },
): Promise<PurgeSampleResult> {
  const emptyCounts = {
    clients: 0,
    properties: 0,
    units: 0,
    tenancies: 0,
    tenants: 0,
    notices: 0,
    ledgerEntries: 0,
    remittances: 0,
    documents: 0,
  };

  const sampleClientIds = await getSampleClientIds(tx, input.chamberId, {
    includeArchived: true,
  });
  if (sampleClientIds.length === 0) {
    return { purged: false, counts: emptyCounts };
  }

  // 1. Traverse sample dependency graph strictly scoped to this chamber
  const sampleProps = await tx
    .select({ id: properties.id })
    .from(properties)
    .where(
      and(
        eq(properties.chamberId, input.chamberId),
        inArray(properties.clientId, sampleClientIds),
      ),
    );
  const samplePropertyIds = sampleProps.map((p) => p.id);

  const sampleUnits =
    samplePropertyIds.length > 0
      ? await tx
          .select({ id: units.id })
          .from(units)
          .where(
            and(
              eq(units.chamberId, input.chamberId),
              inArray(units.propertyId, samplePropertyIds),
            ),
          )
      : [];
  const sampleUnitIds = sampleUnits.map((u) => u.id);

  const sampleTenancyRows =
    sampleUnitIds.length > 0
      ? await tx
          .select({ id: tenancies.id, tenantId: tenancies.tenantId })
          .from(tenancies)
          .where(
            and(
              eq(tenancies.chamberId, input.chamberId),
              inArray(tenancies.unitId, sampleUnitIds),
            ),
          )
      : [];
  const sampleTenancyIds = sampleTenancyRows.map((t) => t.id);

  const sampleNoticeRows =
    sampleTenancyIds.length > 0
      ? await tx
          .select({ id: statutoryNotices.id })
          .from(statutoryNotices)
          .where(
            and(
              eq(statutoryNotices.chamberId, input.chamberId),
              inArray(statutoryNotices.tenancyId, sampleTenancyIds),
            ),
          )
      : [];
  const sampleNoticeIds = sampleNoticeRows.map((n) => n.id);

  const sampleRemittanceRows = await tx
    .select({ id: remittances.id })
    .from(remittances)
    .where(
      and(
        eq(remittances.chamberId, input.chamberId),
        inArray(remittances.clientId, sampleClientIds),
      ),
    );
  const sampleRemittanceIds = sampleRemittanceRows.map((r) => r.id);

  const ledgerOrConditions = [
    inArray(ledgerEntries.clientId, sampleClientIds),
    ...(samplePropertyIds.length > 0
      ? [inArray(ledgerEntries.propertyId, samplePropertyIds)]
      : []),
    ...(sampleTenancyIds.length > 0
      ? [inArray(ledgerEntries.tenancyId, sampleTenancyIds)]
      : []),
    ...(sampleRemittanceIds.length > 0
      ? [inArray(ledgerEntries.remittanceId, sampleRemittanceIds)]
      : []),
  ];

  const sampleLedgerRows = await tx
    .select({ id: ledgerEntries.id })
    .from(ledgerEntries)
    .where(
      and(
        eq(ledgerEntries.chamberId, input.chamberId),
        or(...ledgerOrConditions),
      ),
    );
  const sampleLedgerEntryIds = sampleLedgerRows.map((l) => l.id);

  const namedSampleTenants = await tx
    .select({ id: tenants.id })
    .from(tenants)
    .where(
      and(
        eq(tenants.chamberId, input.chamberId),
        ilike(tenants.fullName, "%(Sample)%"),
      ),
    );

  const candidateTenantIds = Array.from(
    new Set([
      ...sampleTenancyRows.map((t) => t.tenantId),
      ...namedSampleTenants.map((t) => t.id),
    ]),
  );

  // 2. Delete in strict child -> parent FK order (ON DELETE RESTRICT safe)

  // 2a. Documents referencing any sample entity
  const docOrConditions = [
    inArray(documents.clientId, sampleClientIds),
    ...(samplePropertyIds.length > 0
      ? [inArray(documents.propertyId, samplePropertyIds)]
      : []),
    ...(sampleUnitIds.length > 0
      ? [inArray(documents.unitId, sampleUnitIds)]
      : []),
    ...(sampleTenancyIds.length > 0
      ? [inArray(documents.tenancyId, sampleTenancyIds)]
      : []),
    ...(sampleLedgerEntryIds.length > 0
      ? [inArray(documents.ledgerEntryId, sampleLedgerEntryIds)]
      : []),
    ...(sampleNoticeIds.length > 0
      ? [inArray(documents.statutoryNoticeId, sampleNoticeIds)]
      : []),
    ...(sampleRemittanceIds.length > 0
      ? [inArray(documents.remittanceId, sampleRemittanceIds)]
      : []),
  ];

  const deletedDocs = await tx
    .delete(documents)
    .where(
      and(eq(documents.chamberId, input.chamberId), or(...docOrConditions)),
    )
    .returning({ id: documents.id });

  // 2b. Notification logs on sample tenancies
  if (sampleTenancyIds.length > 0) {
    await tx
      .delete(notificationLogs)
      .where(
        and(
          eq(notificationLogs.chamberId, input.chamberId),
          inArray(notificationLogs.tenancyId, sampleTenancyIds),
        ),
      );
  }

  // 2c. Remittance allocations on sample remittances or sample ledger entries
  const allocOrConditions = [
    ...(sampleRemittanceIds.length > 0
      ? [inArray(remittanceAllocations.remittanceId, sampleRemittanceIds)]
      : []),
    ...(sampleLedgerEntryIds.length > 0
      ? [inArray(remittanceAllocations.ledgerEntryId, sampleLedgerEntryIds)]
      : []),
  ];
  if (allocOrConditions.length > 0) {
    await tx
      .delete(remittanceAllocations)
      .where(
        and(
          eq(remittanceAllocations.chamberId, input.chamberId),
          or(...allocOrConditions),
        ),
      );
  }

  // 2d. Sample ledger entries (self-referencing reversals first, then originals)
  if (sampleLedgerEntryIds.length > 0) {
    await tx.execute(
      sql`SELECT set_config('app.purging_sample_portfolio', 'true', true)`,
    );
    try {
      await tx
        .delete(ledgerEntries)
        .where(
          and(
            eq(ledgerEntries.chamberId, input.chamberId),
            inArray(ledgerEntries.id, sampleLedgerEntryIds),
            isNotNull(ledgerEntries.reversalOfEntryId),
          ),
        );

      await tx
        .delete(ledgerEntries)
        .where(
          and(
            eq(ledgerEntries.chamberId, input.chamberId),
            inArray(ledgerEntries.id, sampleLedgerEntryIds),
          ),
        );
    } finally {
      await tx.execute(
        sql`SELECT set_config('app.purging_sample_portfolio', '', true)`,
      );
    }
  }

  // 2e. Sample remittances
  if (sampleRemittanceIds.length > 0) {
    await tx
      .delete(remittances)
      .where(
        and(
          eq(remittances.chamberId, input.chamberId),
          inArray(remittances.id, sampleRemittanceIds),
        ),
      );
  }

  // 2f. Sample statutory notices
  if (sampleNoticeIds.length > 0) {
    await tx
      .delete(statutoryNotices)
      .where(
        and(
          eq(statutoryNotices.chamberId, input.chamberId),
          inArray(statutoryNotices.id, sampleNoticeIds),
        ),
      );
  }

  // 2g. Sample rent cycles
  if (sampleTenancyIds.length > 0) {
    await tx
      .delete(rentCycles)
      .where(
        and(
          eq(rentCycles.chamberId, input.chamberId),
          inArray(rentCycles.tenancyId, sampleTenancyIds),
        ),
      );
  }

  // 2h. Sample tenancies
  if (sampleTenancyIds.length > 0) {
    await tx
      .delete(tenancies)
      .where(
        and(
          eq(tenancies.chamberId, input.chamberId),
          inArray(tenancies.id, sampleTenancyIds),
        ),
      );
  }

  // 2i. Sample tenants (ONLY those with zero remaining real tenancies!)
  let deletedTenantsCount = 0;
  if (candidateTenantIds.length > 0) {
    const stillUsedRows = await tx
      .select({ tenantId: tenancies.tenantId })
      .from(tenancies)
      .where(
        and(
          eq(tenancies.chamberId, input.chamberId),
          inArray(tenancies.tenantId, candidateTenantIds),
        ),
      );
    const stillUsedSet = new Set(stillUsedRows.map((r) => r.tenantId));
    const safeToDeleteTenantIds = candidateTenantIds.filter(
      (id) => !stillUsedSet.has(id),
    );

    if (safeToDeleteTenantIds.length > 0) {
      const deletedTenants = await tx
        .delete(tenants)
        .where(
          and(
            eq(tenants.chamberId, input.chamberId),
            inArray(tenants.id, safeToDeleteTenantIds),
          ),
        )
        .returning({ id: tenants.id });
      deletedTenantsCount = deletedTenants.length;
    }
  }

  // 2j. Sample units
  if (sampleUnitIds.length > 0) {
    await tx
      .delete(units)
      .where(
        and(
          eq(units.chamberId, input.chamberId),
          inArray(units.id, sampleUnitIds),
        ),
      );
  }

  // 2k. Sample properties
  if (samplePropertyIds.length > 0) {
    await tx
      .delete(properties)
      .where(
        and(
          eq(properties.chamberId, input.chamberId),
          inArray(properties.id, samplePropertyIds),
        ),
      );
  }

  // 2l. Sample clients
  await tx
    .delete(clients)
    .where(
      and(
        eq(clients.chamberId, input.chamberId),
        inArray(clients.id, sampleClientIds),
      ),
    );

  // 2m. Reset sequences ONLY if zero real ledger entries / remittances remain
  const [[remainingLedger], [remainingRemittances]] = await Promise.all([
    tx
      .select({ total: count() })
      .from(ledgerEntries)
      .where(eq(ledgerEntries.chamberId, input.chamberId)),
    tx
      .select({ total: count() })
      .from(remittances)
      .where(eq(remittances.chamberId, input.chamberId)),
  ]);

  if ((remainingLedger?.total ?? 0) === 0) {
    await tx
      .delete(chamberSequences)
      .where(
        and(
          eq(chamberSequences.chamberId, input.chamberId),
          sql`NOT (${chamberSequences.seqKey} LIKE 'STATEMENT_%')`,
        ),
      );
  }

  if ((remainingRemittances?.total ?? 0) === 0) {
    await tx
      .delete(chamberSequences)
      .where(
        and(
          eq(chamberSequences.chamberId, input.chamberId),
          sql`${chamberSequences.seqKey} LIKE 'STATEMENT_%'`,
        ),
      );
  }

  const counts = {
    clients: sampleClientIds.length,
    properties: samplePropertyIds.length,
    units: sampleUnitIds.length,
    tenancies: sampleTenancyIds.length,
    tenants: deletedTenantsCount,
    notices: sampleNoticeIds.length,
    ledgerEntries: sampleLedgerEntryIds.length,
    remittances: sampleRemittanceIds.length,
    documents: deletedDocs.length,
  };

  await tx.insert(auditLogs).values({
    chamberId: input.chamberId,
    actorUserId: input.actorUserId,
    action: "SAMPLE_PORTFOLIO_CLEARED",
    targetTable: "clients",
    targetId: sampleClientIds[0],
    metadata: counts,
  });

  return { purged: true, counts };
}
