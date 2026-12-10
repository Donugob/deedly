"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { withChamberContext } from "@/db";
import { parseMajorToMinor } from "@/lib/money";
import { requireChamberContext } from "@/lib/session";
import { formStr } from "@/lib/utils";
import { logServiceChargePayment } from "./service-charge-service";

export type ServiceChargeActionResult =
  | { ok: true; entryId: string; receiptNumber: string | null }
  | { ok: false; error: string };

const serviceChargeSchema = z.object({
  tenancyId: z.string().uuid("Select a valid tenancy"),
  amountMajor: z.string().trim().min(1, "Service charge amount is required"),
  paymentMethod: z.string().trim().max(50).optional().or(z.literal("")),
  bankReference: z.string().trim().max(120).optional().or(z.literal("")),
  periodStart: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("")),
  periodEnd: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("")),
  description: z.string().trim().max(500).optional().or(z.literal("")),
  transactionDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Valid payment date required"),
});

export async function logServiceChargePaymentAction(
  formData: FormData,
): Promise<ServiceChargeActionResult> {
  const ctx = await requireChamberContext();
  const parsed = serviceChargeSchema.safeParse({
    tenancyId: formStr(formData, "tenancyId"),
    amountMajor: formStr(formData, "amountMajor"),
    paymentMethod: formStr(formData, "paymentMethod"),
    bankReference: formStr(formData, "bankReference"),
    periodStart: formStr(formData, "periodStart"),
    periodEnd: formStr(formData, "periodEnd"),
    description: formStr(formData, "description"),
    transactionDate: formStr(formData, "transactionDate"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error:
        parsed.error.issues[0]?.message ?? "Invalid service charge details.",
    };
  }

  let amountMinor: bigint;
  try {
    amountMinor = parseMajorToMinor(parsed.data.amountMajor);
  } catch (err) {
    return {
      ok: false,
      error: (err as Error).message || "Invalid service charge amount.",
    };
  }

  try {
    const entry = await withChamberContext(ctx.chamber.id, (tx) =>
      logServiceChargePayment(tx, {
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        role: ctx.role,
        rolePermissions: ctx.chamber.rolePermissions,
        tenancyId: parsed.data.tenancyId,
        amountMinor,
        paymentMethod: parsed.data.paymentMethod || "BANK_TRANSFER",
        bankReference: parsed.data.bankReference || null,
        periodStart: parsed.data.periodStart || null,
        periodEnd: parsed.data.periodEnd || null,
        description: parsed.data.description || null,
        transactionDate: parsed.data.transactionDate,
      }),
    );

    revalidatePath(`/tenancies/${parsed.data.tenancyId}`);
    revalidatePath("/ledger");
    revalidatePath("/dashboard");
    return {
      ok: true,
      entryId: entry.id,
      receiptNumber: entry.receiptNumber,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to record service charge payment.",
    };
  }
}
