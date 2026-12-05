"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { withChamberContext } from "@/db";
import { requireChamberContext } from "@/lib/session";
import {
  approveRemittance,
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
