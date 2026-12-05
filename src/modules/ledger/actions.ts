"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { withChamberContext } from "@/db";
import { parseMajorToMinor, serializeMinor } from "@/lib/money";
import { assertPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { formStr } from "@/lib/utils";
import { logRentPayment, voidLedgerGroup } from "./service";

const logPaymentSchema = z.object({
  tenancyId: z.string().uuid(),
  rentCycleId: z.string().uuid().optional().or(z.literal("")),
  amountPaid: z.string().trim().min(1, "Amount paid is required"),
  paymentMethod: z.string().trim().min(2, "Payment method is required").max(50),
  bankReference: z.string().trim().max(120).optional().or(z.literal("")),
  transactionDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Valid payment date required"),
  description: z.string().trim().max(500).optional().or(z.literal("")),
  idempotencyKey: z.string().trim().min(8).max(128),
  forceAdvanceWithWaiver: z.boolean().default(false),
  waivedReason: z.string().trim().max(300).optional().or(z.literal("")),
});

export type LedgerActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string };

export async function logRentPaymentAction(formData: FormData): Promise<
  LedgerActionResult<{
    idempotentReplay: boolean;
    receiptEntryId: string;
    receiptNumber: string;
    managementFeeMinor: string;
    netLandlordMinor: string;
    cycleStatus: string;
    cycleAdvanced: boolean;
    noticeWaiverWarning: boolean;
  }>
> {
  const ctx = await requireChamberContext();
  assertPermission(ctx.role, "payment:log");

  const parsed = logPaymentSchema.safeParse({
    tenancyId: formStr(formData, "tenancyId"),
    rentCycleId: formStr(formData, "rentCycleId"),
    amountPaid: formStr(formData, "amountPaid"),
    paymentMethod: formStr(formData, "paymentMethod") || "BANK_TRANSFER",
    bankReference: formStr(formData, "bankReference"),
    transactionDate: formStr(formData, "transactionDate"),
    description: formStr(formData, "description"),
    idempotencyKey: formStr(formData, "idempotencyKey"),
    forceAdvanceWithWaiver: formData.get("forceAdvanceWithWaiver") === "on",
    waivedReason: formStr(formData, "waivedReason"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid payment details.",
    };
  }

  let amountPaidMinor: bigint;
  try {
    amountPaidMinor = parseMajorToMinor(parsed.data.amountPaid);
    if (amountPaidMinor <= 0n) {
      return { ok: false, error: "Payment amount must be greater than zero." };
    }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Invalid amount format.",
    };
  }

  try {
    const res = await withChamberContext(ctx.chamber.id, (tx) =>
      logRentPayment(tx, {
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        tenancyId: parsed.data.tenancyId,
        rentCycleId: parsed.data.rentCycleId || undefined,
        amountPaidMinor,
        paymentMethod: parsed.data.paymentMethod,
        bankReference: parsed.data.bankReference || null,
        transactionDate: parsed.data.transactionDate,
        description: parsed.data.description || null,
        idempotencyKey: parsed.data.idempotencyKey,
        forceAdvanceWithWaiver: parsed.data.forceAdvanceWithWaiver,
        waivedReason: parsed.data.waivedReason || null,
      }),
    );

    revalidatePath(`/tenancies/${parsed.data.tenancyId}`);
    revalidatePath("/tenancies");
    revalidatePath("/ledger");
    revalidatePath("/dashboard");

    return {
      ok: true,
      data: {
        idempotentReplay: res.idempotentReplay,
        receiptEntryId: res.receiptEntryId,
        receiptNumber: res.receiptNumber,
        managementFeeMinor: serializeMinor(res.managementFeeMinor),
        netLandlordMinor: serializeMinor(res.netLandlordMinor),
        cycleStatus: res.cycleStatus,
        cycleAdvanced: res.cycleAdvanced,
        noticeWaiverWarning: res.noticeWaiverWarning,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to log rent payment.",
    };
  }
}

export async function voidLedgerGroupAction(
  transactionGroupId: string,
  reason: string,
): Promise<LedgerActionResult<{ reversedCount: number }>> {
  const ctx = await requireChamberContext();
  assertPermission(ctx.role, "ledger:void");

  try {
    const res = await withChamberContext(ctx.chamber.id, (tx) =>
      voidLedgerGroup(tx, {
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        role: ctx.role,
        transactionGroupId,
        reason,
      }),
    );

    revalidatePath("/ledger");
    revalidatePath("/tenancies");
    revalidatePath("/dashboard");
    return { ok: true, data: { reversedCount: res.reversedCount } };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to void transaction.",
    };
  }
}
