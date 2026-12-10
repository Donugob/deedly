import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import type { ChamberTx } from "@/db";
import {
  auditLogs,
  chambers,
  clients,
  ledgerEntries,
  properties,
  remittanceAllocations,
  remittances,
  rentCycles,
  statutoryNotices,
  tenancies,
  units,
} from "@/db/schema";
import { computeNextCycle, todayIsoUtc, type TenancyType } from "@/lib/dates";
import { calculateFeeMinor } from "@/lib/money";
import { assertPermission, type ChamberRole } from "@/lib/rbac";

export interface LogRentPaymentInput {
  chamberId: string;
  actorUserId: string;
  tenancyId: string;
  rentCycleId?: string;
  amountPaidMinor: bigint;
  paymentMethod: string;
  bankReference?: string | null;
  transactionDate?: string;
  description?: string | null;
  idempotencyKey: string;
  forceAdvanceWithWaiver?: boolean;
  waivedReason?: string | null;
}

export interface LogRentPaymentResult {
  idempotentReplay: boolean;
  receiptEntryId: string;
  receiptNumber: string;
  transactionGroupId: string;
  managementFeeMinor: bigint;
  netLandlordMinor: bigint;
  cycleStatus: string;
  cycleAdvanced: boolean;
  noticeWaiverWarning: boolean;
}

async function getNonVoidedCycleRentTotal(
  tx: ChamberTx,
  chamberId: string,
  rentCycleId: string,
): Promise<bigint> {
  const rows = await tx.execute<{ total: string }>(sql`
    SELECT COALESCE(SUM(le.amount_minor), 0)::text AS total
    FROM ledger_entries le
    WHERE le.chamber_id = ${chamberId}::uuid
      AND le.rent_cycle_id = ${rentCycleId}::uuid
      AND le.entry_type = 'RENT_PAYMENT'
      AND NOT EXISTS (
        SELECT 1
        FROM ledger_entries rev
        WHERE rev.chamber_id = le.chamber_id
          AND rev.reversal_of_entry_id = le.id
      )
  `);
  return BigInt(rows[0]?.total ?? "0");
}

/**
 * 11-step atomic fiduciary rent payment, partial-payment accumulation,
 * BigInt half-up commission split, and cycle rollover transaction.
 */
export async function logRentPayment(
  tx: ChamberTx,
  input: LogRentPaymentInput,
): Promise<LogRentPaymentResult> {
  if (input.amountPaidMinor <= 0n) {
    throw new Error("Payment amount must be greater than zero.");
  }
  if (!input.idempotencyKey.trim()) {
    throw new Error("Idempotency key is required.");
  }

  // 1. Idempotency check
  const [existing] = await tx
    .select()
    .from(ledgerEntries)
    .where(
      and(
        eq(ledgerEntries.chamberId, input.chamberId),
        eq(ledgerEntries.idempotencyKey, input.idempotencyKey),
      ),
    )
    .limit(1);

  if (existing) {
    const [coupledFee] = await tx
      .select({ amountMinor: ledgerEntries.amountMinor })
      .from(ledgerEntries)
      .where(
        and(
          eq(ledgerEntries.chamberId, input.chamberId),
          eq(ledgerEntries.transactionGroupId, existing.transactionGroupId),
          eq(ledgerEntries.entryType, "MANAGEMENT_FEE"),
        ),
      )
      .limit(1);

    const fee = coupledFee?.amountMinor ?? 0n;
    const cycleStatus = existing.rentCycleId
      ? (
          await tx
            .select({ status: rentCycles.status })
            .from(rentCycles)
            .where(eq(rentCycles.id, existing.rentCycleId))
            .limit(1)
        )[0]?.status ?? "OPEN"
      : "OPEN";

    return {
      idempotentReplay: true,
      receiptEntryId: existing.id,
      receiptNumber: existing.receiptNumber ?? "",
      transactionGroupId: existing.transactionGroupId,
      managementFeeMinor: fee,
      netLandlordMinor: existing.amountMinor - fee,
      cycleStatus,
      cycleAdvanced: false,
      noticeWaiverWarning: false,
    };
  }

  // 2. Lock tenancy row FOR UPDATE and resolve linked entities
  const lockedTenancyRows = await tx.execute<{ id: string }>(sql`
    SELECT id FROM tenancies
    WHERE id = ${input.tenancyId}::uuid AND chamber_id = ${input.chamberId}::uuid
    FOR UPDATE
  `);
  if (lockedTenancyRows.length === 0) {
    throw new Error("Tenancy not found in this chamber.");
  }

  const [contextRow] = await tx
    .select({
      tenancy: tenancies,
      unit: units,
      property: properties,
      client: clients,
      chamber: chambers,
    })
    .from(tenancies)
    .innerJoin(
      units,
      and(eq(units.id, tenancies.unitId), eq(units.chamberId, tenancies.chamberId)),
    )
    .innerJoin(
      properties,
      and(
        eq(properties.id, units.propertyId),
        eq(properties.chamberId, units.chamberId),
      ),
    )
    .innerJoin(
      clients,
      and(
        eq(clients.id, properties.clientId),
        eq(clients.chamberId, properties.chamberId),
      ),
    )
    .innerJoin(chambers, eq(chambers.id, tenancies.chamberId))
    .where(
      and(
        eq(tenancies.id, input.tenancyId),
        eq(tenancies.chamberId, input.chamberId),
      ),
    )
    .limit(1);

  if (!contextRow) {
    throw new Error("Unable to resolve tenancy portfolio context.");
  }

  // 3. Lock target rent cycle FOR UPDATE
  let targetCycle: typeof rentCycles.$inferSelect | undefined;
  if (input.rentCycleId) {
    await tx.execute(sql`
      SELECT id FROM rent_cycles
      WHERE id = ${input.rentCycleId}::uuid AND chamber_id = ${input.chamberId}::uuid
      FOR UPDATE
    `);
    [targetCycle] = await tx
      .select()
      .from(rentCycles)
      .where(
        and(
          eq(rentCycles.id, input.rentCycleId),
          eq(rentCycles.tenancyId, input.tenancyId),
          eq(rentCycles.chamberId, input.chamberId),
        ),
      )
      .limit(1);
  } else {
    const openCycles = await tx
      .select()
      .from(rentCycles)
      .where(
        and(
          eq(rentCycles.tenancyId, input.tenancyId),
          eq(rentCycles.chamberId, input.chamberId),
          sql`${rentCycles.status} IN ('OPEN', 'PARTIALLY_PAID')`,
        ),
      )
      .orderBy(asc(rentCycles.cycleNumber))
      .limit(1);
    targetCycle = openCycles[0];
    if (targetCycle) {
      await tx.execute(sql`
        SELECT id FROM rent_cycles WHERE id = ${targetCycle.id}::uuid FOR UPDATE
      `);
    }
  }

  if (!targetCycle) {
    throw new Error("No open rent cycle found for this tenancy.");
  }

  // 4. Atomic per-chamber serialized receipt number
  const txDate = input.transactionDate || todayIsoUtc();
  const year = txDate.slice(0, 4);
  const seqKey = `RECEIPT_${year}`;
  const seqRows = await tx.execute<{ last_value: string }>(sql`
    INSERT INTO chamber_sequences (chamber_id, seq_key, last_value)
    VALUES (${input.chamberId}::uuid, ${seqKey}, 1)
    ON CONFLICT (chamber_id, seq_key)
    DO UPDATE SET last_value = chamber_sequences.last_value + 1
    RETURNING last_value::text
  `);
  const seqNum = Number(seqRows[0]?.last_value ?? "1");
  const receiptNumber = `RCP-${year}-${String(seqNum).padStart(4, "0")}`;

  // 5. Resolve commission bps & BigInt half-up management fee
  const commissionBps =
    contextRow.client.customCommissionBps ??
    contextRow.chamber.defaultCommissionBps;
  const managementFeeMinor = calculateFeeMinor(
    input.amountPaidMinor,
    commissionBps,
  );
  const transactionGroupId = crypto.randomUUID();
  const currency = contextRow.tenancy.currency;

  // 6-7. Insert RENT_PAYMENT (CREDIT, LANDLORD_TRUST)
  const [rentEntry] = await tx
    .insert(ledgerEntries)
    .values({
      chamberId: input.chamberId,
      clientId: contextRow.client.id,
      propertyId: contextRow.property.id,
      unitId: contextRow.unit.id,
      tenancyId: contextRow.tenancy.id,
      rentCycleId: targetCycle.id,
      transactionGroupId,
      idempotencyKey: input.idempotencyKey,
      fundBucket: "LANDLORD_TRUST",
      entryType: "RENT_PAYMENT",
      direction: "CREDIT",
      currency,
      amountMinor: input.amountPaidMinor,
      paymentMethod: input.paymentMethod,
      bankReference: input.bankReference || null,
      receiptNumber,
      periodCoveredStart: targetCycle.periodStart,
      periodCoveredEnd: targetCycle.periodEnd,
      description:
        input.description?.trim() ||
        `Rent payment for ${contextRow.unit.unitLabel} (Cycle #${targetCycle.cycleNumber})`,
      recordedBy: input.actorUserId,
      transactionDate: txDate,
    })
    .returning();

  // 8. Insert coupled MANAGEMENT_FEE (DEBIT, LANDLORD_TRUST)
  if (managementFeeMinor > 0n) {
    await tx.insert(ledgerEntries).values({
      chamberId: input.chamberId,
      clientId: contextRow.client.id,
      propertyId: contextRow.property.id,
      unitId: contextRow.unit.id,
      tenancyId: contextRow.tenancy.id,
      rentCycleId: targetCycle.id,
      transactionGroupId,
      fundBucket: "LANDLORD_TRUST",
      entryType: "MANAGEMENT_FEE",
      direction: "DEBIT",
      currency,
      amountMinor: managementFeeMinor,
      periodCoveredStart: targetCycle.periodStart,
      periodCoveredEnd: targetCycle.periodEnd,
      description: `Management commission (${(commissionBps / 100).toFixed(2).replace(/\.00$/, "")}%) on ${receiptNumber}`,
      recordedBy: input.actorUserId,
      transactionDate: txDate,
    });
  }

  // 9. Re-sum cycle payments & conditionally advance lease cycle
  const totalPaid = await getNonVoidedCycleRentTotal(
    tx,
    input.chamberId,
    targetCycle.id,
  );
  const fullySatisfied = totalPaid >= targetCycle.rentDueMinor;
  const shouldAdvance = fullySatisfied || Boolean(input.forceAdvanceWithWaiver);

  let cycleStatus = targetCycle.status;
  let cycleAdvanced = false;

  if (shouldAdvance) {
    cycleStatus = fullySatisfied ? "PAID" : "WAIVED";
    await tx
      .update(rentCycles)
      .set({
        status: cycleStatus,
        waivedReason: !fullySatisfied ? (input.waivedReason || "Counsel waiver") : null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(rentCycles.id, targetCycle.id),
          eq(rentCycles.chamberId, input.chamberId),
        ),
      );

    // Advance periodic active tenancy to the next billing cycle
    const tType = contextRow.tenancy.tenancyType as TenancyType;
    if (tType !== "FIXED_TERM" && contextRow.tenancy.status === "ACTIVE") {
      const next = computeNextCycle(targetCycle.periodEnd, tType);
      await tx
        .insert(rentCycles)
        .values({
          chamberId: input.chamberId,
          tenancyId: contextRow.tenancy.id,
          cycleNumber: targetCycle.cycleNumber + 1,
          periodStart: next.periodStart,
          periodEnd: next.periodEnd,
          currency,
          rentDueMinor: contextRow.tenancy.agreedRentMinor,
          serviceChargeDueMinor: contextRow.tenancy.serviceChargeMinor,
          status: "OPEN",
        })
        .onConflictDoNothing();

      await tx
        .update(tenancies)
        .set({
          currentCycleStart: next.periodStart,
          currentCycleEnd: next.periodEnd,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(tenancies.id, contextRow.tenancy.id),
            eq(tenancies.chamberId, input.chamberId),
          ),
        );
      cycleAdvanced = true;
    }
  } else if (totalPaid > 0n) {
    cycleStatus = "PARTIALLY_PAID";
    await tx
      .update(rentCycles)
      .set({ status: "PARTIALLY_PAID", updatedAt: new Date() })
      .where(
        and(
          eq(rentCycles.id, targetCycle.id),
          eq(rentCycles.chamberId, input.chamberId),
        ),
      );
  }

  // 10. Check for active SERVED Notice to Quit (legal waiver warning)
  const activeQuitNotices = await tx
    .select({ id: statutoryNotices.id })
    .from(statutoryNotices)
    .where(
      and(
        eq(statutoryNotices.chamberId, input.chamberId),
        eq(statutoryNotices.tenancyId, contextRow.tenancy.id),
        eq(statutoryNotices.noticeType, "NOTICE_TO_QUIT"),
        eq(statutoryNotices.status, "SERVED"),
      ),
    )
    .limit(1);

  const noticeWaiverWarning = activeQuitNotices.length > 0;

  // 11. Append immutable audit log
  await tx.insert(auditLogs).values({
    chamberId: input.chamberId,
    actorUserId: input.actorUserId,
    action: "RENT_PAYMENT_LOGGED",
    targetTable: "ledger_entries",
    targetId: rentEntry.id,
    metadata: {
      receiptNumber,
      transactionGroupId,
      amountPaidMinor: input.amountPaidMinor.toString(),
      managementFeeMinor: managementFeeMinor.toString(),
      cycleStatus,
      cycleAdvanced,
      noticeWaiverWarning,
    },
  });

  return {
    idempotentReplay: false,
    receiptEntryId: rentEntry.id,
    receiptNumber,
    transactionGroupId,
    managementFeeMinor,
    netLandlordMinor: input.amountPaidMinor - managementFeeMinor,
    cycleStatus,
    cycleAdvanced,
    noticeWaiverWarning,
  };
}

export interface VoidLedgerGroupInput {
  chamberId: string;
  actorUserId: string;
  role: ChamberRole;
  transactionGroupId: string;
  reason: string;
}

export interface VoidLedgerGroupResult {
  reversedCount: number;
  reversalIds: string[];
}

/**
 * PRINCIPAL-only atomic coupled reversal of all entries sharing a transaction_group_id.
 */
export async function voidLedgerGroup(
  tx: ChamberTx,
  input: VoidLedgerGroupInput,
): Promise<VoidLedgerGroupResult> {
  assertPermission(input.role, "ledger:void");

  const reason = input.reason.trim();
  if (reason.length < 5) {
    throw new Error("A reversal reason of at least 5 characters is required.");
  }

  const originals = await tx
    .select()
    .from(ledgerEntries)
    .where(
      and(
        eq(ledgerEntries.chamberId, input.chamberId),
        eq(ledgerEntries.transactionGroupId, input.transactionGroupId),
        ne(ledgerEntries.entryType, "VOID_REVERSAL"),
      ),
    );

  if (originals.length === 0) {
    throw new Error("No reversible ledger entries found for this transaction.");
  }

  // Guard 1: Check none already reversed
  for (const orig of originals) {
    const [existingRev] = await tx
      .select({ id: ledgerEntries.id })
      .from(ledgerEntries)
      .where(
        and(
          eq(ledgerEntries.chamberId, input.chamberId),
          eq(ledgerEntries.reversalOfEntryId, orig.id),
        ),
      )
      .limit(1);

    if (existingRev) {
      throw new Error("This transaction has already been voided.");
    }

    // Guard 2: Check not allocated to any active (DRAFT, APPROVED, or PAID) remittance
    const activeAllocs = await tx
      .select({ id: remittanceAllocations.id })
      .from(remittanceAllocations)
      .innerJoin(
        remittances,
        and(
          eq(remittances.id, remittanceAllocations.remittanceId),
          eq(remittances.chamberId, remittanceAllocations.chamberId),
        ),
      )
      .where(
        and(
          eq(remittanceAllocations.chamberId, input.chamberId),
          eq(remittanceAllocations.ledgerEntryId, orig.id),
          inArray(remittances.status, ["DRAFT", "APPROVED", "PAID"]),
        ),
      )
      .limit(1);

    if (activeAllocs.length > 0) {
      throw new Error(
        "Cannot void an entry allocated to an active remittance statement. Cancel or void the remittance first.",
      );
    }
  }

  const txDate = todayIsoUtc();
  const reversalIds: string[] = [];
  const affectedCycleIds = new Set<string>();

  for (const orig of originals) {
    const oppositeDirection = orig.direction === "CREDIT" ? "DEBIT" : "CREDIT";
    const [rev] = await tx
      .insert(ledgerEntries)
      .values({
        chamberId: input.chamberId,
        clientId: orig.clientId,
        propertyId: orig.propertyId,
        unitId: orig.unitId,
        tenancyId: orig.tenancyId,
        rentCycleId: orig.rentCycleId,
        transactionGroupId: orig.transactionGroupId,
        fundBucket: orig.fundBucket,
        entryType: "VOID_REVERSAL",
        direction: oppositeDirection,
        currency: orig.currency,
        amountMinor: orig.amountMinor,
        reversalOfEntryId: orig.id,
        description: `VOID REVERSAL (${orig.entryType}): ${reason}`,
        recordedBy: input.actorUserId,
        transactionDate: txDate,
      })
      .returning();

    reversalIds.push(rev.id);
    if (orig.entryType === "RENT_PAYMENT" && orig.rentCycleId) {
      affectedCycleIds.add(orig.rentCycleId);
    }
  }

  // Recalculate affected rent cycles
  for (const cycleId of affectedCycleIds) {
    const [cycle] = await tx
      .select()
      .from(rentCycles)
      .where(
        and(
          eq(rentCycles.id, cycleId),
          eq(rentCycles.chamberId, input.chamberId),
        ),
      )
      .limit(1);

    if (!cycle) continue;
    const remainingPaid = await getNonVoidedCycleRentTotal(
      tx,
      input.chamberId,
      cycleId,
    );
    const nextStatus =
      remainingPaid >= cycle.rentDueMinor
        ? "PAID"
        : remainingPaid > 0n
          ? "PARTIALLY_PAID"
          : "OPEN";

    await tx
      .update(rentCycles)
      .set({ status: nextStatus, updatedAt: new Date() })
      .where(
        and(
          eq(rentCycles.id, cycleId),
          eq(rentCycles.chamberId, input.chamberId),
        ),
      );
  }

  await tx.insert(auditLogs).values({
    chamberId: input.chamberId,
    actorUserId: input.actorUserId,
    action: "LEDGER_GROUP_VOIDED",
    targetTable: "ledger_entries",
    targetId: originals[0].id,
    metadata: {
      transactionGroupId: input.transactionGroupId,
      reversedCount: reversalIds.length,
      reason,
    },
  });

  return { reversedCount: reversalIds.length, reversalIds };
}
