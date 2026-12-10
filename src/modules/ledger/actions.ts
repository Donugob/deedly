"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { withChamberContext } from "@/db";
import { auditLogs } from "@/db/schema";
import { formatDateRange } from "@/lib/dates";
import { sendEmail } from "@/lib/email";
import { renderRentReceiptEmail } from "@/lib/email-templates";
import { parseMajorToMinor, serializeMinor } from "@/lib/money";
import { checkRateLimit } from "@/lib/rate-limit";
import { assertPermission } from "@/lib/rbac";
import { getChamberWithBranding, requireChamberContext } from "@/lib/session";
import { formStr } from "@/lib/utils";
import { buildRentReceiptPdf } from "@/pdf/builders";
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
  assertPermission(ctx.role, "payment:log", ctx.chamber.rolePermissions);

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
  assertPermission(ctx.role, "ledger:void", ctx.chamber.rolePermissions);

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

export async function emailRentReceiptAction(
  entryId: string,
  recipientEmail: string,
): Promise<{ ok: true; message?: string } | { ok: false; error: string }> {
  const ctx = await requireChamberContext();
  assertPermission(ctx.role, "payment:log", ctx.chamber.rolePermissions);

  if (!z.string().uuid().safeParse(entryId).success) {
    return { ok: false, error: "Invalid receipt identifier." };
  }

  const emailParsed = z.string().trim().email("Enter a valid email address.").safeParse(recipientEmail);
  if (!emailParsed.success) {
    return { ok: false, error: emailParsed.error.issues[0]?.message ?? "Invalid email address." };
  }

  const [chamberRl, rcptRl] = await Promise.all([
    checkRateLimit({
      key: `email-send:${ctx.chamber.id}`,
      windowSeconds: 3600,
      max: 30,
    }),
    checkRateLimit({
      key: `email-rcpt:${ctx.chamber.id}:${emailParsed.data.toLowerCase()}`,
      windowSeconds: 3600,
      max: 5,
    }),
  ]);
  if (!chamberRl.allowed || !rcptRl.allowed) {
    return {
      ok: false,
      error: "Too many emails sent recently. Please wait before sending again.",
    };
  }

  try {
    const brandedChamber = await getChamberWithBranding(ctx.chamber);
    const built = await withChamberContext(ctx.chamber.id, (tx) =>
      buildRentReceiptPdf(tx, brandedChamber, entryId),
    );
    if (!built) {
      return { ok: false, error: "Receipt not found." };
    }

    const { record, receiptNumber, amountFormatted, pdfBuffer } = built;
    const isServiceCharge = record.entry.entryType === "SERVICE_CHARGE_PAYMENT";
    const rendered = renderRentReceiptEmail({
      chamberName: ctx.chamber.name,
      tenantName: record.tenant?.fullName ?? "Tenant",
      receiptNumber,
      amountFormatted,
      propertyTitle: record.property.title,
      unitLabel: record.unit?.unitLabel ?? "Premises",
      transactionDate: record.entry.transactionDate,
      periodLabel:
        record.entry.periodCoveredStart && record.entry.periodCoveredEnd
          ? formatDateRange(
              record.entry.periodCoveredStart,
              record.entry.periodCoveredEnd,
            )
          : null,
      paymentTitle: isServiceCharge
        ? "Official Service Charge Receipt"
        : "Official Rent Receipt",
    });

    const result = await sendEmail({
      to: emailParsed.data,
      replyTo: ctx.chamber.email,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      tags: ["receipt"],
      attachments: [
        {
          filename: `${receiptNumber}.pdf`,
          content: pdfBuffer,
          contentType: "application/pdf",
        },
      ],
    });

    if (!result.sent) {
      return {
        ok: false,
        error:
          result.skippedReason ||
          "Email delivery is not configured yet. Configure SENDBYTE_API_KEY to send receipts.",
      };
    }

    await withChamberContext(ctx.chamber.id, async (tx) => {
      await tx.insert(auditLogs).values({
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        action: "RECEIPT_EMAILED",
        targetTable: "ledger_entries",
        targetId: record.entry.id,
        metadata: {
          receiptNumber,
          recipientEmail: emailParsed.data,
          emailId: result.id ?? null,
        },
      });
    });

    return {
      ok: true,
      message: `Receipt ${receiptNumber} emailed to ${emailParsed.data}.`,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to email receipt.",
    };
  }
}
