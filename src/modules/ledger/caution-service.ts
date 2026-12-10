import { and, eq, sql } from "drizzle-orm";
import type { ChamberTx } from "@/db";
import { auditLogs, ledgerEntries, properties, tenancies, units } from "@/db/schema";
import { todayIsoUtc } from "@/lib/dates";
import {
  assertPermission,
  type ChamberRole,
  type ChamberRolePermissions,
} from "@/lib/rbac";

/**
 * Returns the live held Caution Deposit balance (in minor units) for a tenancy.
 * Computes SUM(CREDIT) - SUM(DEBIT) in the CAUTION_DEPOSIT bucket, excluding
 * any entries that have been voided via a VOID_REVERSAL.
 */
export async function getTenancyCautionDepositBalance(
  tx: ChamberTx,
  chamberId: string,
  tenancyId: string,
): Promise<bigint> {
  const rows = await tx.execute<{ balance_minor: string }>(sql`
    SELECT
      COALESCE(
        SUM(
          CASE
            WHEN le.direction = 'CREDIT' THEN le.amount_minor
            ELSE -le.amount_minor
          END
        ),
        0
      )::text AS balance_minor
    FROM ledger_entries le
    WHERE le.chamber_id = ${chamberId}::uuid
      AND le.tenancy_id = ${tenancyId}::uuid
      AND le.fund_bucket = 'CAUTION_DEPOSIT'
      AND le.entry_type != 'VOID_REVERSAL'
      AND NOT EXISTS (
        SELECT 1
        FROM ledger_entries rev
        WHERE rev.chamber_id = le.chamber_id
          AND rev.reversal_of_entry_id = le.id
      )
  `);

  const bal = BigInt(rows[0]?.balance_minor ?? "0");
  return bal > 0n ? bal : 0n;
}

export interface SettleCautionDepositInput {
  chamberId: string;
  actorUserId: string;
  role: ChamberRole;
  rolePermissions?: ChamberRolePermissions | null;
  tenancyId: string;
  refundMinor: bigint;
  damageDeductionMinor?: bigint;
  damageReason?: string | null;
  paymentMethod?: string | null;
  bankReference?: string | null;
  transactionDate?: string;
}

export async function settleCautionDeposit(
  tx: ChamberTx,
  input: SettleCautionDepositInput,
) {
  assertPermission(input.role, "payment:log", input.rolePermissions);

  const refundMinor = input.refundMinor;
  const damageDeductionMinor = input.damageDeductionMinor ?? 0n;

  if (refundMinor < 0n || damageDeductionMinor < 0n) {
    throw new Error("Refund and repair deduction amounts cannot be negative.");
  }
  const totalSettledMinor = refundMinor + damageDeductionMinor;
  if (totalSettledMinor <= 0n) {
    throw new Error(
      "Enter a refund amount or repair deduction amount greater than zero.",
    );
  }
  if (damageDeductionMinor > 0n && (!input.damageReason || input.damageReason.trim().length < 3)) {
    throw new Error(
      "A written reason is required when retaining any portion of a caution deposit for repairs or damages.",
    );
  }

  // Row-lock tenancy to serialize concurrent caution deposit settlements
  await tx.execute(sql`
    SELECT id FROM tenancies
    WHERE id = ${input.tenancyId}::uuid AND chamber_id = ${input.chamberId}::uuid
    FOR UPDATE
  `);

  const [row] = await tx
    .select({
      tenancy: tenancies,
      unit: units,
      property: properties,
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
    .where(
      and(
        eq(tenancies.id, input.tenancyId),
        eq(tenancies.chamberId, input.chamberId),
      ),
    )
    .limit(1);

  if (!row) {
    throw new Error("Tenancy not found in this chamber.");
  }

  const heldMinor = await getTenancyCautionDepositBalance(
    tx,
    input.chamberId,
    input.tenancyId,
  );

  if (heldMinor <= 0n) {
    throw new Error("This tenancy does not hold an unsettled caution deposit balance.");
  }
  if (totalSettledMinor > heldMinor) {
    throw new Error(
      "Total refund plus repair deduction cannot exceed the held caution deposit balance.",
    );
  }

  const txDate = input.transactionDate || todayIsoUtc();
  const currency = row.tenancy.currency.trim();
  const transactionGroupId = crypto.randomUUID();
  const createdIds: string[] = [];

  if (refundMinor > 0n) {
    const [refundEntry] = await tx
      .insert(ledgerEntries)
      .values({
        chamberId: input.chamberId,
        clientId: row.property.clientId,
        propertyId: row.property.id,
        unitId: row.unit.id,
        tenancyId: row.tenancy.id,
        transactionGroupId,
        fundBucket: "CAUTION_DEPOSIT",
        entryType: "CAUTION_DEPOSIT_REFUND",
        direction: "DEBIT",
        currency,
        amountMinor: refundMinor,
        paymentMethod: input.paymentMethod?.trim() || "BANK_TRANSFER",
        bankReference: input.bankReference?.trim() || null,
        description: `Caution deposit refund to tenant (${row.unit.unitLabel}, ${row.property.title})`,
        recordedBy: input.actorUserId,
        transactionDate: txDate,
      })
      .returning({ id: ledgerEntries.id });
    createdIds.push(refundEntry.id);
  }

  if (damageDeductionMinor > 0n) {
    const reason = input.damageReason!.trim();
    const [forfeitEntry] = await tx
      .insert(ledgerEntries)
      .values({
        chamberId: input.chamberId,
        clientId: row.property.clientId,
        propertyId: row.property.id,
        unitId: row.unit.id,
        tenancyId: row.tenancy.id,
        transactionGroupId,
        fundBucket: "CAUTION_DEPOSIT",
        entryType: "CAUTION_DEPOSIT_REFUND",
        direction: "DEBIT",
        currency,
        amountMinor: damageDeductionMinor,
        expenseInstructionRef: reason.slice(0, 255),
        description: `Caution deposit retained for repairs/damages: ${reason}`,
        recordedBy: input.actorUserId,
        transactionDate: txDate,
      })
      .returning({ id: ledgerEntries.id });
    createdIds.push(forfeitEntry.id);
  }

  const remainingMinor = heldMinor - totalSettledMinor;

  await tx.insert(auditLogs).values({
    chamberId: input.chamberId,
    actorUserId: input.actorUserId,
    action: "CAUTION_DEPOSIT_SETTLED",
    targetTable: "tenancies",
    targetId: row.tenancy.id,
    metadata: {
      transactionGroupId,
      entryIds: createdIds,
      currency,
      refundMinor: refundMinor.toString(),
      damageDeductionMinor: damageDeductionMinor.toString(),
      remainingMinor: remainingMinor.toString(),
      damageReason: input.damageReason?.trim() || null,
      bankReference: input.bankReference?.trim() || null,
    },
  });

  return {
    transactionGroupId,
    entryIds: createdIds,
    remainingMinor,
  };
}
