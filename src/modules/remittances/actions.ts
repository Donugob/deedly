"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { withChamberContext } from "@/db";
import { auditLogs } from "@/db/schema";
import { sendEmail } from "@/lib/email";
import { renderRemittanceStatementEmail } from "@/lib/email-templates";
import { checkRateLimit } from "@/lib/rate-limit";
import { assertPermission } from "@/lib/rbac";
import { getChamberWithBranding, requireChamberContext } from "@/lib/session";
import { buildRemittanceStatementPdf } from "@/pdf/builders";
import {
  approveRemittance,
  createAndPayRemittance,
  createRemittanceDraft,
  markRemittancePaid,
  voidRemittance,
} from "./service";

export type RemittanceActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string };

const createSchema = z.object({
  clientId: z.string().uuid("Select a valid client"),
  currency: z.enum(["NGN", "USD", "GBP", "EUR"]).default("NGN"),
  ledgerEntryIds: z
    .array(z.string().uuid())
    .min(1, "Select at least one ledger entry"),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
});

export async function createRemittanceDraftAction(input: {
  clientId: string;
  currency: string;
  ledgerEntryIds: string[];
  notes?: string;
}): Promise<RemittanceActionResult<{ id: string; statementNumber: string }>> {
  const ctx = await requireChamberContext();
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid remittance parameters.",
    };
  }

  try {
    const created = await withChamberContext(ctx.chamber.id, (tx) =>
      createRemittanceDraft(tx, {
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        role: ctx.role,
        rolePermissions: ctx.chamber.rolePermissions,
        clientId: parsed.data.clientId,
        currency: parsed.data.currency,
        ledgerEntryIds: parsed.data.ledgerEntryIds,
        notes: parsed.data.notes || null,
      }),
    );

    revalidatePath("/remittances");
    revalidatePath(`/clients/${parsed.data.clientId}`);
    return {
      ok: true,
      data: { id: created.id, statementNumber: created.statementNumber },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to draft remittance.",
    };
  }
}

const createAndPaySchema = createSchema.extend({
  bankReference: z
    .string()
    .trim()
    .min(1, "Enter the bank transfer reference.")
    .max(120, "Bank transfer reference is too long."),
  transactionDate: z.string().trim().optional(),
});

export async function createAndPayRemittanceAction(input: {
  clientId: string;
  currency: string;
  ledgerEntryIds: string[];
  bankReference: string;
  transactionDate?: string;
  notes?: string;
}): Promise<RemittanceActionResult<{ id: string; statementNumber: string }>> {
  const ctx = await requireChamberContext();
  const parsed = createAndPaySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid payout details.",
    };
  }

  try {
    const result = await withChamberContext(ctx.chamber.id, (tx) =>
      createAndPayRemittance(tx, {
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        role: ctx.role,
        rolePermissions: ctx.chamber.rolePermissions,
        clientId: parsed.data.clientId,
        currency: parsed.data.currency,
        ledgerEntryIds: parsed.data.ledgerEntryIds,
        bankReference: parsed.data.bankReference,
        transactionDate: parsed.data.transactionDate,
        notes: parsed.data.notes || null,
      }),
    );

    revalidatePath("/remittances");
    revalidatePath(`/clients/${parsed.data.clientId}`);
    revalidatePath("/ledger");
    revalidatePath("/dashboard");
    return {
      ok: true,
      data: {
        id: result.remittance.id,
        statementNumber: result.remittance.statementNumber,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to record payout right now.",
    };
  }
}

export async function approveRemittanceAction(
  remittanceId: string,
): Promise<RemittanceActionResult> {
  const ctx = await requireChamberContext();
  try {
    await withChamberContext(ctx.chamber.id, (tx) =>
      approveRemittance(tx, {
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        role: ctx.role,
        rolePermissions: ctx.chamber.rolePermissions,
        remittanceId,
      }),
    );
    revalidatePath("/remittances");
    revalidatePath(`/remittances/${remittanceId}`);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to approve remittance.",
    };
  }
}

export async function markRemittancePaidAction(input: {
  remittanceId: string;
  bankReference: string;
  transactionDate?: string;
}): Promise<RemittanceActionResult> {
  const ctx = await requireChamberContext();
  try {
    await withChamberContext(ctx.chamber.id, (tx) =>
      markRemittancePaid(tx, {
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        role: ctx.role,
        rolePermissions: ctx.chamber.rolePermissions,
        remittanceId: input.remittanceId,
        bankReference: input.bankReference,
        transactionDate: input.transactionDate,
      }),
    );
    revalidatePath("/remittances");
    revalidatePath(`/remittances/${input.remittanceId}`);
    revalidatePath("/ledger");
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to mark remittance as paid.",
    };
  }
}

export async function voidRemittanceAction(input: {
  remittanceId: string;
  voidReason: string;
}): Promise<RemittanceActionResult> {
  const ctx = await requireChamberContext();
  try {
    await withChamberContext(ctx.chamber.id, (tx) =>
      voidRemittance(tx, {
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        role: ctx.role,
        rolePermissions: ctx.chamber.rolePermissions,
        remittanceId: input.remittanceId,
        voidReason: input.voidReason,
      }),
    );
    revalidatePath("/remittances");
    revalidatePath(`/remittances/${input.remittanceId}`);
    revalidatePath("/ledger");
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to void remittance.",
    };
  }
}

export async function emailRemittanceStatementAction(
  remittanceId: string,
  recipientEmail: string,
): Promise<{ ok: true; message?: string } | { ok: false; error: string }> {
  const ctx = await requireChamberContext();
  assertPermission(ctx.role, "remittance:prepare", ctx.chamber.rolePermissions);

  if (!z.string().uuid().safeParse(remittanceId).success) {
    return { ok: false, error: "Invalid remittance identifier." };
  }

  const emailParsed = z
    .string()
    .trim()
    .email("Enter a valid email address.")
    .safeParse(recipientEmail);
  if (!emailParsed.success) {
    return {
      ok: false,
      error: emailParsed.error.issues[0]?.message ?? "Invalid email address.",
    };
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
      buildRemittanceStatementPdf(tx, brandedChamber, remittanceId),
    );
    if (!built) {
      return { ok: false, error: "Remittance statement not found." };
    }

    const rendered = renderRemittanceStatementEmail({
      chamberName: ctx.chamber.name,
      clientName: built.detail.client.fullName,
      statementNumber: built.detail.remittance.statementNumber,
      statusLabel: built.statusLabel,
      grossFormatted: built.grossCollectedFormatted,
      deductionsFormatted: built.totalDeductionsFormatted,
      netFormatted: built.netPayoutFormatted,
      bankReference: built.detail.remittance.bankReference,
    });

    const result = await sendEmail({
      to: emailParsed.data,
      replyTo: ctx.chamber.email,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      tags: ["remittance"],
      attachments: [
        {
          filename: `${built.detail.remittance.statementNumber}.pdf`,
          content: built.pdfBuffer,
          contentType: "application/pdf",
        },
      ],
    });

    if (!result.sent) {
      return {
        ok: false,
        error:
          result.skippedReason ||
          "Email delivery is not configured yet. Configure SENDBYTE_API_KEY to email statements.",
      };
    }

    await withChamberContext(ctx.chamber.id, async (tx) => {
      await tx.insert(auditLogs).values({
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        action: "REMITTANCE_EMAILED",
        targetTable: "remittances",
        targetId: built.detail.remittance.id,
        metadata: {
          statementNumber: built.detail.remittance.statementNumber,
          recipientEmail: emailParsed.data,
          emailId: result.id ?? null,
        },
      });
    });

    return {
      ok: true,
      message: `Statement ${built.detail.remittance.statementNumber} emailed to ${emailParsed.data}.`,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to email remittance statement.",
    };
  }
}
