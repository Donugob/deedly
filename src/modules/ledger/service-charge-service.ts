import { and, eq, sql } from "drizzle-orm";
import type { ChamberTx } from "@/db";
import { auditLogs, ledgerEntries, properties, tenancies, units } from "@/db/schema";
import { todayIsoUtc } from "@/lib/dates";
import {
  assertPermission,
  type ChamberRole,
  type ChamberRolePermissions,
} from "@/lib/rbac";

export interface LogServiceChargePaymentInput {
  chamberId: string;
  actorUserId: string;
  role: ChamberRole;
  rolePermissions?: ChamberRolePermissions | null;
  tenancyId: string;
  amountMinor: bigint;
  paymentMethod?: string | null;
  bankReference?: string | null;
  periodStart?: string | null;
  periodEnd?: string | null;
  description?: string | null;
  transactionDate?: string;
}

export async function logServiceChargePayment(
  tx: ChamberTx,
  input: LogServiceChargePaymentInput,
) {
  assertPermission(input.role, "payment:log", input.rolePermissions);

  if (input.amountMinor <= 0n) {
    throw new Error("Service charge amount must be greater than zero.");
  }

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

  const txDate = input.transactionDate || todayIsoUtc();
  const currency = row.tenancy.currency.trim();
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

  const [entry] = await tx
    .insert(ledgerEntries)
    .values({
      chamberId: input.chamberId,
      clientId: row.property.clientId,
      propertyId: row.property.id,
      unitId: row.unit.id,
      tenancyId: row.tenancy.id,
      fundBucket: "SERVICE_CHARGE",
      entryType: "SERVICE_CHARGE_PAYMENT",
      direction: "CREDIT",
      currency,
      amountMinor: input.amountMinor,
      paymentMethod: input.paymentMethod?.trim() || "BANK_TRANSFER",
      bankReference: input.bankReference?.trim() || null,
      receiptNumber,
      periodCoveredStart: input.periodStart || null,
      periodCoveredEnd: input.periodEnd || null,
      description:
        input.description?.trim() ||
        `Service charge payment (${row.unit.unitLabel}, ${row.property.title})`,
      recordedBy: input.actorUserId,
      transactionDate: txDate,
    })
    .returning();

  await tx.insert(auditLogs).values({
    chamberId: input.chamberId,
    actorUserId: input.actorUserId,
    action: "SERVICE_CHARGE_LOGGED",
    targetTable: "ledger_entries",
    targetId: entry.id,
    metadata: {
      tenancyId: row.tenancy.id,
      receiptNumber,
      currency,
      amountMinor: input.amountMinor.toString(),
    },
  });

  return entry;
}
