import { and, desc, eq, sql } from "drizzle-orm";
import type { ChamberTx } from "@/db";
import {
  auditLogs,
  ledgerEntries,
  properties,
  rentCycles,
  tenancies,
  tenants,
  units,
} from "@/db/schema";
import {
  addDays,
  computeCycleEnd,
  getDefaultStatutoryNoticeRule,
  todayIsoUtc,
  type NoticePeriodUnit,
  type TenancyType,
} from "@/lib/dates";

export interface AssignTenancyInput {
  chamberId: string;
  actorUserId: string;
  unitId: string;
  existingTenantId?: string;
  newTenant?: {
    fullName: string;
    phone: string;
    whatsappPhone?: string | null;
    email?: string | null;
    occupationOrBusiness?: string | null;
    guarantorName?: string | null;
    guarantorPhone?: string | null;
    idType?: string | null;
    idNumber?: string | null;
  };
  tenancyType: TenancyType;
  jurisdictionState?: string;
  requiresNoticeToQuit?: boolean;
  noticePeriodValue?: number | null;
  noticePeriodUnit?: NoticePeriodUnit | null;
  anniversaryRuleApplies?: boolean;
  currency?: string;
  agreedRentMinor: bigint;
  serviceChargeMinor?: bigint;
  cautionDepositMinor?: bigint;
  startDate: string;
  customEndDate?: string;
  nextRentReviewDate?: string | null;
  // Optional initial letting charges collected at onboarding
  agencyFeeMinor?: bigint;
  legalFeeMinor?: bigint;
  cautionDepositCollected?: boolean;
  serviceChargeCollected?: boolean;
  paymentMethod?: string | null;
  bankReference?: string | null;
}

export interface AssignTenancyResult {
  tenancyId: string;
  tenantId: string;
  rentCycleId: string;
  currentCycleStart: string;
  currentCycleEnd: string;
}

export async function assignTenancy(
  tx: ChamberTx,
  input: AssignTenancyInput,
): Promise<AssignTenancyResult> {
  if (input.agreedRentMinor <= 0n) {
    throw new Error("Agreed rent must be greater than zero.");
  }

  const [unitRow] = await tx
    .select({
      unit: units,
      property: properties,
    })
    .from(units)
    .innerJoin(
      properties,
      and(
        eq(properties.id, units.propertyId),
        eq(properties.chamberId, units.chamberId),
      ),
    )
    .where(and(eq(units.id, input.unitId), eq(units.chamberId, input.chamberId)))
    .limit(1);

  if (!unitRow) {
    throw new Error("Target unit not found in this chamber.");
  }

  let tenantId = input.existingTenantId;
  if (!tenantId) {
    if (!input.newTenant) {
      throw new Error("Tenant details are required.");
    }
    const [createdTenant] = await tx
      .insert(tenants)
      .values({
        chamberId: input.chamberId,
        fullName: input.newTenant.fullName,
        phone: input.newTenant.phone,
        whatsappPhone: input.newTenant.whatsappPhone || input.newTenant.phone,
        email: input.newTenant.email || null,
        occupationOrBusiness: input.newTenant.occupationOrBusiness || null,
        guarantorName: input.newTenant.guarantorName || null,
        guarantorPhone: input.newTenant.guarantorPhone || null,
        idType: input.newTenant.idType || null,
        idNumber: input.newTenant.idNumber || null,
      })
      .returning();
    tenantId = createdTenant.id;
  }

  const jurisdictionState = input.jurisdictionState || unitRow.property.state;
  const defaults = getDefaultStatutoryNoticeRule(
    input.tenancyType,
    jurisdictionState,
  );

  const requiresNoticeToQuit =
    input.requiresNoticeToQuit ?? defaults.requiresNoticeToQuit;
  const noticePeriodValue = requiresNoticeToQuit
    ? (input.noticePeriodValue ?? defaults.noticePeriodValue)
    : null;
  const noticePeriodUnit = requiresNoticeToQuit
    ? (input.noticePeriodUnit ?? defaults.noticePeriodUnit)
    : null;
  const anniversaryRuleApplies =
    input.anniversaryRuleApplies ?? defaults.anniversaryRuleApplies;

  const currency = input.currency || unitRow.unit.currency || "NGN";
  const currentCycleStart = input.startDate;
  const currentCycleEnd = computeCycleEnd(
    currentCycleStart,
    input.tenancyType,
    input.customEndDate,
  );
  const serviceChargeMinor = input.serviceChargeMinor ?? 0n;
  const cautionDepositMinor = input.cautionDepositMinor ?? 0n;

  const [tenancy] = await tx
    .insert(tenancies)
    .values({
      chamberId: input.chamberId,
      unitId: input.unitId,
      tenantId,
      tenancyType: input.tenancyType,
      jurisdictionState,
      requiresNoticeToQuit,
      noticePeriodValue,
      noticePeriodUnit,
      anniversaryRuleApplies,
      currency,
      agreedRentMinor: input.agreedRentMinor,
      serviceChargeMinor,
      cautionDepositMinor,
      startDate: input.startDate,
      currentCycleStart,
      currentCycleEnd,
      nextRentReviewDate: input.nextRentReviewDate || null,
      status: "ACTIVE",
    })
    .returning();

  const [cycle] = await tx
    .insert(rentCycles)
    .values({
      chamberId: input.chamberId,
      tenancyId: tenancy.id,
      cycleNumber: 1,
      periodStart: currentCycleStart,
      periodEnd: currentCycleEnd,
      currency,
      rentDueMinor: input.agreedRentMinor,
      serviceChargeDueMinor: serviceChargeMinor,
      status: "OPEN",
    })
    .returning();

  const groupId = crypto.randomUUID();
  const txDate = todayIsoUtc();
  const initialEntries: Array<typeof ledgerEntries.$inferInsert> = [];

  if (input.agencyFeeMinor && input.agencyFeeMinor > 0n) {
    initialEntries.push({
      chamberId: input.chamberId,
      clientId: unitRow.property.clientId,
      propertyId: unitRow.property.id,
      unitId: unitRow.unit.id,
      tenancyId: tenancy.id,
      rentCycleId: cycle.id,
      transactionGroupId: groupId,
      fundBucket: "CHAMBER_REVENUE",
      entryType: "AGENCY_FEE",
      direction: "CREDIT",
      currency,
      amountMinor: input.agencyFeeMinor,
      paymentMethod: input.paymentMethod || null,
      bankReference: input.bankReference || null,
      description: `Initial letting agency fee (${unitRow.unit.unitLabel})`,
      recordedBy: input.actorUserId,
      transactionDate: txDate,
    });
  }

  if (input.legalFeeMinor && input.legalFeeMinor > 0n) {
    initialEntries.push({
      chamberId: input.chamberId,
      clientId: unitRow.property.clientId,
      propertyId: unitRow.property.id,
      unitId: unitRow.unit.id,
      tenancyId: tenancy.id,
      rentCycleId: cycle.id,
      transactionGroupId: groupId,
      fundBucket: "CHAMBER_REVENUE",
      entryType: "LEGAL_FEE",
      direction: "CREDIT",
      currency,
      amountMinor: input.legalFeeMinor,
      paymentMethod: input.paymentMethod || null,
      bankReference: input.bankReference || null,
      description: `Initial letting legal/agreement fee (${unitRow.unit.unitLabel})`,
      recordedBy: input.actorUserId,
      transactionDate: txDate,
    });
  }

  if (input.cautionDepositCollected && cautionDepositMinor > 0n) {
    initialEntries.push({
      chamberId: input.chamberId,
      clientId: unitRow.property.clientId,
      propertyId: unitRow.property.id,
      unitId: unitRow.unit.id,
      tenancyId: tenancy.id,
      rentCycleId: cycle.id,
      transactionGroupId: groupId,
      fundBucket: "CAUTION_DEPOSIT",
      entryType: "CAUTION_DEPOSIT_RECEIPT",
      direction: "CREDIT",
      currency,
      amountMinor: cautionDepositMinor,
      paymentMethod: input.paymentMethod || null,
      bankReference: input.bankReference || null,
      description: `Refundable caution deposit held in trust (${unitRow.unit.unitLabel})`,
      recordedBy: input.actorUserId,
      transactionDate: txDate,
    });
  }

  if (input.serviceChargeCollected && serviceChargeMinor > 0n) {
    initialEntries.push({
      chamberId: input.chamberId,
      clientId: unitRow.property.clientId,
      propertyId: unitRow.property.id,
      unitId: unitRow.unit.id,
      tenancyId: tenancy.id,
      rentCycleId: cycle.id,
      transactionGroupId: groupId,
      fundBucket: "SERVICE_CHARGE",
      entryType: "SERVICE_CHARGE_PAYMENT",
      direction: "CREDIT",
      currency,
      amountMinor: serviceChargeMinor,
      paymentMethod: input.paymentMethod || null,
      bankReference: input.bankReference || null,
      description: `Service charge received (${unitRow.unit.unitLabel})`,
      recordedBy: input.actorUserId,
      transactionDate: txDate,
    });
  }

  if (initialEntries.length > 0) {
    await tx.insert(ledgerEntries).values(initialEntries);
  }

  await tx.insert(auditLogs).values({
    chamberId: input.chamberId,
    actorUserId: input.actorUserId,
    action: "TENANCY_ASSIGNED",
    targetTable: "tenancies",
    targetId: tenancy.id,
    metadata: {
      unitId: input.unitId,
      tenantId,
      tenancyType: input.tenancyType,
      currentCycleStart,
      currentCycleEnd,
    },
  });

  return {
    tenancyId: tenancy.id,
    tenantId,
    rentCycleId: cycle.id,
    currentCycleStart,
    currentCycleEnd,
  };
}

export interface OpenNextRentCycleInput {
  chamberId: string;
  actorUserId: string;
  tenancyId: string;
  newAgreedRentMinor?: bigint;
  customPeriodEnd?: string | null;
  reason?: string | null;
  idempotentIfOpen?: boolean;
}

export async function openNextRentCycle(
  tx: ChamberTx,
  input: OpenNextRentCycleInput,
) {
  // Serialize concurrent cycle openings on the same tenancy
  await tx.execute(sql`
    SELECT id FROM tenancies
    WHERE id = ${input.tenancyId}::uuid AND chamber_id = ${input.chamberId}::uuid
    FOR UPDATE
  `);

  const [tenancy] = await tx
    .select()
    .from(tenancies)
    .where(
      and(
        eq(tenancies.id, input.tenancyId),
        eq(tenancies.chamberId, input.chamberId),
      ),
    )
    .limit(1);

  if (!tenancy) {
    throw new Error("Tenancy not found in this chamber.");
  }
  if (tenancy.status === "TERMINATED") {
    throw new Error("Cannot open a new rent cycle on an ended tenancy.");
  }

  const existingCycles = await tx
    .select()
    .from(rentCycles)
    .where(
      and(
        eq(rentCycles.tenancyId, tenancy.id),
        eq(rentCycles.chamberId, input.chamberId),
      ),
    )
    .orderBy(desc(rentCycles.cycleNumber));

  const alreadyOpen = existingCycles.find(
    (c) => c.status === "OPEN" || c.status === "PARTIALLY_PAID",
  );
  if (alreadyOpen) {
    if (input.idempotentIfOpen) {
      return { alreadyOpen: true as const, cycle: alreadyOpen };
    }
    throw new Error(
      `This tenancy already has an open rent cycle (Cycle #${alreadyOpen.cycleNumber}).`,
    );
  }

  const latest = existingCycles[0];
  const nextCycleNumber = (latest?.cycleNumber ?? 0) + 1;
  const tenancyType = tenancy.tenancyType as TenancyType;
  const periodStart = latest
    ? addDays(latest.periodEnd, 1)
    : tenancy.currentCycleStart;
  const periodEnd = input.customPeriodEnd?.trim()
    ? computeCycleEnd(periodStart, "FIXED_TERM", input.customPeriodEnd.trim())
    : computeCycleEnd(periodStart, tenancyType);

  if (periodEnd < periodStart) {
    throw new Error("Renewal end date cannot precede the cycle start date.");
  }

  const nextRentMinor = input.newAgreedRentMinor ?? tenancy.agreedRentMinor;
  if (nextRentMinor <= 0n) {
    throw new Error("Renewal rent must be greater than zero.");
  }

  const [created] = await tx
    .insert(rentCycles)
    .values({
      chamberId: input.chamberId,
      tenancyId: tenancy.id,
      cycleNumber: nextCycleNumber,
      periodStart,
      periodEnd,
      currency: tenancy.currency.trim(),
      rentDueMinor: nextRentMinor,
      serviceChargeDueMinor: tenancy.serviceChargeMinor,
      status: "OPEN",
    })
    .returning();

  await tx
    .update(tenancies)
    .set({
      currentCycleStart: periodStart,
      currentCycleEnd: periodEnd,
      agreedRentMinor: nextRentMinor,
      status: "ACTIVE",
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(tenancies.id, tenancy.id),
        eq(tenancies.chamberId, input.chamberId),
      ),
    );

  await tx.insert(auditLogs).values({
    chamberId: input.chamberId,
    actorUserId: input.actorUserId,
    action: "RENT_CYCLE_OPENED",
    targetTable: "tenancies",
    targetId: tenancy.id,
    metadata: {
      tenancyId: tenancy.id,
      cycleNumber: nextCycleNumber,
      periodStart,
      periodEnd,
      rentDueMinor: nextRentMinor.toString(),
      reason: input.reason?.trim() || null,
    },
  });

  return { alreadyOpen: false as const, cycle: created };
}
