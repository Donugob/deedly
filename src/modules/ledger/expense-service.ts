import { and, eq } from "drizzle-orm";
import type { ChamberTx } from "@/db";
import { auditLogs, ledgerEntries, properties } from "@/db/schema";
import { todayIsoUtc } from "@/lib/dates";
import {
  assertPermission,
  type ChamberRole,
  type ChamberRolePermissions,
} from "@/lib/rbac";

export interface LogPropertyExpenseInput {
  chamberId: string;
  actorUserId: string;
  role: ChamberRole;
  rolePermissions?: ChamberRolePermissions | null;
  propertyId: string;
  unitId?: string | null;
  fundBucket?: "LANDLORD_TRUST" | "SERVICE_CHARGE";
  currency?: string;
  amountMinor: bigint;
  expenseInstructionRef: string;
  description: string;
  paymentMethod?: string | null;
  bankReference?: string | null;
  transactionDate?: string;
}

export async function logPropertyExpense(
  tx: ChamberTx,
  input: LogPropertyExpenseInput,
) {
  assertPermission(input.role, "expense:log", input.rolePermissions);

  if (input.amountMinor <= 0n) {
    throw new Error("Expense amount must be greater than zero.");
  }
  if (!input.expenseInstructionRef.trim()) {
    throw new Error(
      "Landlord instruction reference is required for every property expense deduction.",
    );
  }
  if (!input.description.trim()) {
    throw new Error("Expense description is required.");
  }

  const [property] = await tx
    .select()
    .from(properties)
    .where(
      and(
        eq(properties.id, input.propertyId),
        eq(properties.chamberId, input.chamberId),
      ),
    )
    .limit(1);

  if (!property) {
    throw new Error("Property not found in this chamber.");
  }

  const txDate = input.transactionDate || todayIsoUtc();
  const currency = (input.currency || "NGN").toUpperCase();
  const fundBucket = input.fundBucket ?? "LANDLORD_TRUST";

  const [entry] = await tx
    .insert(ledgerEntries)
    .values({
      chamberId: input.chamberId,
      clientId: property.clientId,
      propertyId: property.id,
      unitId: input.unitId || null,
      fundBucket,
      entryType: "PROPERTY_EXPENSE",
      direction: "DEBIT",
      currency,
      amountMinor: input.amountMinor,
      paymentMethod: input.paymentMethod?.trim() || null,
      bankReference: input.bankReference?.trim() || null,
      expenseInstructionRef: input.expenseInstructionRef.trim(),
      description: input.description.trim(),
      recordedBy: input.actorUserId,
      transactionDate: txDate,
    })
    .returning();

  await tx.insert(auditLogs).values({
    chamberId: input.chamberId,
    actorUserId: input.actorUserId,
    action: "PROPERTY_EXPENSE_LOGGED",
    targetTable: "ledger_entries",
    targetId: entry.id,
    metadata: {
      clientId: property.clientId,
      propertyId: property.id,
      amountMinor: input.amountMinor.toString(),
      currency,
      fundBucket,
      expenseInstructionRef: input.expenseInstructionRef.trim(),
    },
  });

  return entry;
}
