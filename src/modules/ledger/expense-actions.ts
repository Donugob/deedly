"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { withChamberContext } from "@/db";
import { parseMajorToMinor } from "@/lib/money";
import { requireChamberContext } from "@/lib/session";
import { formStr } from "@/lib/utils";
import { logPropertyExpense } from "./expense-service";

export type ExpenseActionResult =
  | { ok: true; entryId: string }
  | { ok: false; error: string };

const expenseSchema = z.object({
  propertyId: z.string().uuid("Select a valid property"),
  fundBucket: z
    .enum(["LANDLORD_TRUST", "SERVICE_CHARGE"])
    .default("LANDLORD_TRUST"),
  currency: z.enum(["NGN", "USD", "GBP", "EUR"]).default("NGN"),
  amountMajor: z.string().trim().min(1, "Expense amount is required"),
  expenseInstructionRef: z
    .string()
    .trim()
    .min(2, "Landlord instruction reference is required")
    .max(255),
  description: z.string().trim().min(3, "Description is required").max(500),
  paymentMethod: z.string().trim().max(50).optional().or(z.literal("")),
  bankReference: z.string().trim().max(120).optional().or(z.literal("")),
  transactionDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Valid transaction date required"),
});

export async function logPropertyExpenseAction(
  formData: FormData,
): Promise<ExpenseActionResult> {
  const ctx = await requireChamberContext();
  const parsed = expenseSchema.safeParse({
    propertyId: formStr(formData, "propertyId"),
    fundBucket: formStr(formData, "fundBucket") || "LANDLORD_TRUST",
    currency: (
      formStr(formData, "currency") || ctx.chamber.defaultCurrency
    ).trim(),
    amountMajor: formStr(formData, "amountMajor"),
    expenseInstructionRef: formStr(formData, "expenseInstructionRef"),
    description: formStr(formData, "description"),
    paymentMethod: formStr(formData, "paymentMethod"),
    bankReference: formStr(formData, "bankReference"),
    transactionDate: formStr(formData, "transactionDate"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid expense details.",
    };
  }

  let amountMinor: bigint;
  try {
    amountMinor = parseMajorToMinor(parsed.data.amountMajor);
  } catch (err) {
    return {
      ok: false,
      error: (err as Error).message || "Invalid expense amount.",
    };
  }

  try {
    const entry = await withChamberContext(ctx.chamber.id, (tx) =>
      logPropertyExpense(tx, {
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        role: ctx.role,
        rolePermissions: ctx.chamber.rolePermissions,
        propertyId: parsed.data.propertyId,
        fundBucket: parsed.data.fundBucket,
        currency: parsed.data.currency,
        amountMinor,
        expenseInstructionRef: parsed.data.expenseInstructionRef,
        description: parsed.data.description,
        paymentMethod: parsed.data.paymentMethod || null,
        bankReference: parsed.data.bankReference || null,
        transactionDate: parsed.data.transactionDate,
      }),
    );

    revalidatePath("/ledger");
    revalidatePath(`/properties/${parsed.data.propertyId}`);
    revalidatePath("/remittances");
    revalidatePath("/dashboard");
    return { ok: true, entryId: entry.id };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to record expense.",
    };
  }
}
