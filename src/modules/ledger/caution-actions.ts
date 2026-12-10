"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { withChamberContext } from "@/db";
import { parseMajorToMinor } from "@/lib/money";
import { requireChamberContext } from "@/lib/session";
import { formStr } from "@/lib/utils";
import { settleCautionDeposit } from "./caution-service";

export type CautionActionResult =
  | { ok: true; remainingMinor: string }
  | { ok: false; error: string };

const settleSchema = z.object({
  tenancyId: z.string().uuid("Invalid tenancy"),
  refundMajor: z.string().trim().optional().or(z.literal("")),
  damageDeductionMajor: z.string().trim().optional().or(z.literal("")),
  damageReason: z.string().trim().max(400).optional().or(z.literal("")),
  paymentMethod: z.string().trim().max(50).optional().or(z.literal("")),
  bankReference: z.string().trim().max(120).optional().or(z.literal("")),
  transactionDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Valid settlement date required"),
});

export async function settleCautionDepositAction(
  formData: FormData,
): Promise<CautionActionResult> {
  const ctx = await requireChamberContext();
  const parsed = settleSchema.safeParse({
    tenancyId: formStr(formData, "tenancyId"),
    refundMajor: formStr(formData, "refundMajor"),
    damageDeductionMajor: formStr(formData, "damageDeductionMajor"),
    damageReason: formStr(formData, "damageReason"),
    paymentMethod: formStr(formData, "paymentMethod"),
    bankReference: formStr(formData, "bankReference"),
    transactionDate: formStr(formData, "transactionDate"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid caution deposit details.",
    };
  }

  let refundMinor = 0n;
  let damageDeductionMinor = 0n;
  try {
    if (parsed.data.refundMajor) {
      refundMinor = parseMajorToMinor(parsed.data.refundMajor);
    }
    if (parsed.data.damageDeductionMajor) {
      damageDeductionMinor = parseMajorToMinor(parsed.data.damageDeductionMajor);
    }
  } catch (err) {
    return {
      ok: false,
      error: (err as Error).message || "Invalid settlement amount.",
    };
  }

  try {
    const res = await withChamberContext(ctx.chamber.id, (tx) =>
      settleCautionDeposit(tx, {
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        role: ctx.role,
        rolePermissions: ctx.chamber.rolePermissions,
        tenancyId: parsed.data.tenancyId,
        refundMinor,
        damageDeductionMinor,
        damageReason: parsed.data.damageReason || null,
        paymentMethod: parsed.data.paymentMethod || "BANK_TRANSFER",
        bankReference: parsed.data.bankReference || null,
        transactionDate: parsed.data.transactionDate,
      }),
    );

    revalidatePath(`/tenancies/${parsed.data.tenancyId}`);
    revalidatePath("/ledger");
    revalidatePath("/dashboard");
    return { ok: true, remainingMinor: res.remainingMinor.toString() };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to settle caution deposit.",
    };
  }
}
