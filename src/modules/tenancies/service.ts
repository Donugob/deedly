import { and, eq } from "drizzle-orm";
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
