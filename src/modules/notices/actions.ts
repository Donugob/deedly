"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { withChamberContext } from "@/db";
import { requireChamberContext } from "@/lib/session";
import { formStr } from "@/lib/utils";
import {
  draftNotice,
  markNoticeServed,
  updateNoticeDraft,
  verifyNoticeByCounsel,
  waiveNotice,
} from "./service";

export type NoticeActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string };

const draftSchema = z.object({
  tenancyId: z.string().uuid(),
  noticeType: z.enum([
    "RENEWAL_DEMAND",
    "NOTICE_TO_QUIT",
    "SEVEN_DAY_INTENTION",
  ]),
  landlordInstructionRef: z.string().trim().max(255).optional().or(z.literal("")),
  issuedDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("")),
  expiresDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("")),
  customBody: z.string().trim().max(12000).optional().or(z.literal("")),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
  approveImmediately: z.boolean().optional(),
});

export async function draftNoticeAction(
  formData: FormData,
): Promise<NoticeActionResult<{ id: string; approved: boolean }>> {
  const ctx = await requireChamberContext();
  const parsed = draftSchema.safeParse({
    tenancyId: formStr(formData, "tenancyId"),
    noticeType: formStr(formData, "noticeType"),
    landlordInstructionRef: formStr(formData, "landlordInstructionRef"),
    issuedDate: formStr(formData, "issuedDate"),
    expiresDate: formStr(formData, "expiresDate"),
    customBody: formStr(formData, "customBody"),
    notes: formStr(formData, "notes"),
    approveImmediately: formStr(formData, "approveImmediately") === "true",
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid notice parameters.",
    };
  }

  try {
    const created = await withChamberContext(ctx.chamber.id, (tx) =>
      draftNotice(tx, {
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        role: ctx.role,
        rolePermissions: ctx.chamber.rolePermissions,
        tenancyId: parsed.data.tenancyId,
        noticeType: parsed.data.noticeType,
        landlordInstructionRef: parsed.data.landlordInstructionRef || null,
        issuedDate: parsed.data.issuedDate || null,
        expiresDate: parsed.data.expiresDate || null,
        customBody: parsed.data.customBody || null,
        notes: parsed.data.notes || null,
        approveImmediately: parsed.data.approveImmediately,
      }),
    );

    revalidatePath("/dashboard");
    revalidatePath("/notices");
    revalidatePath(`/tenancies/${parsed.data.tenancyId}`);
    return {
      ok: true,
      data: { id: created.id, approved: Boolean(created.counselVerifiedAt) },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to prepare notice.",
    };
  }
}

const updateDraftSchema = z.object({
  noticeId: z.string().uuid(),
  tenancyId: z.string().uuid(),
  landlordInstructionRef: z.string().trim().max(255).optional().or(z.literal("")),
  issuedDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("")),
  expiresDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("")),
  customBody: z.string().trim().max(12000).optional().or(z.literal("")),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
  approveNow: z.boolean().optional(),
});

export async function updateNoticeDraftAction(
  formData: FormData,
): Promise<NoticeActionResult<{ id: string; approved: boolean }>> {
  const ctx = await requireChamberContext();
  const parsed = updateDraftSchema.safeParse({
    noticeId: formStr(formData, "noticeId"),
    tenancyId: formStr(formData, "tenancyId"),
    landlordInstructionRef: formStr(formData, "landlordInstructionRef"),
    issuedDate: formStr(formData, "issuedDate"),
    expiresDate: formStr(formData, "expiresDate"),
    customBody: formStr(formData, "customBody"),
    notes: formStr(formData, "notes"),
    approveNow: formStr(formData, "approveNow") === "true",
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid notice updates.",
    };
  }

  try {
    const updated = await withChamberContext(ctx.chamber.id, (tx) =>
      updateNoticeDraft(tx, {
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        role: ctx.role,
        rolePermissions: ctx.chamber.rolePermissions,
        noticeId: parsed.data.noticeId,
        issuedDate: parsed.data.issuedDate || null,
        expiresDate: parsed.data.expiresDate || null,
        landlordInstructionRef: parsed.data.landlordInstructionRef || null,
        customBody: parsed.data.customBody || null,
        notes: parsed.data.notes || null,
        approveNow: parsed.data.approveNow,
      }),
    );

    revalidatePath("/dashboard");
    revalidatePath("/notices");
    revalidatePath(`/tenancies/${parsed.data.tenancyId}`);
    return {
      ok: true,
      data: { id: updated.id, approved: Boolean(updated.counselVerifiedAt) },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to update notice draft.",
    };
  }
}

export async function verifyNoticeAction(
  noticeId: string,
  tenancyId: string,
  expiresDate?: string,
): Promise<NoticeActionResult> {
  const ctx = await requireChamberContext();
  try {
    await withChamberContext(ctx.chamber.id, (tx) =>
      verifyNoticeByCounsel(tx, {
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        role: ctx.role,
        rolePermissions: ctx.chamber.rolePermissions,
        noticeId,
        expiresDate: expiresDate || null,
      }),
    );
    revalidatePath("/dashboard");
    revalidatePath("/notices");
    revalidatePath(`/tenancies/${tenancyId}`);
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to verify notice.",
    };
  }
}

const serveSchema = z.object({
  noticeId: z.string().uuid(),
  tenancyId: z.string().uuid(),
  servedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Valid service date required"),
  expiresDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Valid expiry date required"),
  serviceMethod: z.enum([
    "PERSONAL",
    "SUBSTITUTED_PASTED",
    "COURIER",
    "EMAIL_WHATSAPP",
    "OTHER",
  ]),
  servedByName: z.string().trim().min(2, "Server name is required").max(255),
});

export async function markNoticeServedAction(
  formData: FormData,
): Promise<NoticeActionResult> {
  const ctx = await requireChamberContext();
  const parsed = serveSchema.safeParse({
    noticeId: formStr(formData, "noticeId"),
    tenancyId: formStr(formData, "tenancyId"),
    servedDate: formStr(formData, "servedDate"),
    expiresDate: formStr(formData, "expiresDate"),
    serviceMethod: formStr(formData, "serviceMethod"),
    servedByName: formStr(formData, "servedByName"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid service details.",
    };
  }

  try {
    await withChamberContext(ctx.chamber.id, (tx) =>
      markNoticeServed(tx, {
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        role: ctx.role,
        rolePermissions: ctx.chamber.rolePermissions,
        noticeId: parsed.data.noticeId,
        servedDate: parsed.data.servedDate,
        expiresDate: parsed.data.expiresDate,
        serviceMethod: parsed.data.serviceMethod,
        servedByName: parsed.data.servedByName,
      }),
    );
    revalidatePath("/dashboard");
    revalidatePath("/notices");
    revalidatePath(`/tenancies/${parsed.data.tenancyId}`);
    revalidatePath("/tenancies");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to log service.",
    };
  }
}

export async function waiveNoticeAction(
  noticeId: string,
  tenancyId: string,
  reason: string,
  restoreTenancyActive = true,
): Promise<NoticeActionResult> {
  const ctx = await requireChamberContext();
  try {
    await withChamberContext(ctx.chamber.id, (tx) =>
      waiveNotice(tx, {
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        role: ctx.role,
        rolePermissions: ctx.chamber.rolePermissions,
        noticeId,
        waivedReason: reason,
        restoreTenancyActive,
      }),
    );
    revalidatePath("/dashboard");
    revalidatePath("/notices");
    revalidatePath(`/tenancies/${tenancyId}`);
    revalidatePath("/tenancies");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to waive notice.",
    };
  }
}
