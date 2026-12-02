"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db, withChamberContext } from "@/db";
import { auditLogs, chamberMemberships, chambers } from "@/db/schema";
import { assertPermission } from "@/lib/rbac";
import {
  ACTIVE_CHAMBER_COOKIE,
  requireChamberContext,
  requireSession,
} from "@/lib/session";
import { slugify } from "@/lib/utils";

const chamberSchema = z.object({
  name: z.string().trim().min(2, "Chamber name is required").max(255),
  rcNumber: z.string().trim().max(50).optional().or(z.literal("")),
  email: z.string().trim().email("Valid chamber email is required"),
  phone: z.string().trim().max(50).optional().or(z.literal("")),
  address: z.string().trim().max(500).optional().or(z.literal("")),
  letterheadHeader: z.string().trim().max(500).optional().or(z.literal("")),
  letterheadFooter: z.string().trim().max(500).optional().or(z.literal("")),
  bankName: z.string().trim().max(120).optional().or(z.literal("")),
  bankAccountNumber: z.string().trim().max(30).optional().or(z.literal("")),
  bankAccountName: z.string().trim().max(255).optional().or(z.literal("")),
  defaultCurrency: z.enum(["NGN", "USD", "GBP", "EUR"]).default("NGN"),
  defaultCommissionPercent: z.coerce
    .number()
    .min(0, "Commission cannot be negative")
    .max(100, "Commission cannot exceed 100%")
    .default(10),
});

export type ActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string };

export async function createChamberAction(
  formData: FormData,
): Promise<ActionResult<{ chamberId: string }>> {
  const session = await requireSession();
  const parsed = chamberSchema.safeParse({
    name: formData.get("name"),
    rcNumber: formData.get("rcNumber"),
    email: formData.get("email"),
    phone: formData.get("phone"),
    address: formData.get("address"),
    letterheadHeader: formData.get("letterheadHeader"),
    letterheadFooter: formData.get("letterheadFooter"),
    bankName: formData.get("bankName"),
    bankAccountNumber: formData.get("bankAccountNumber"),
    bankAccountName: formData.get("bankAccountName"),
    defaultCurrency: formData.get("defaultCurrency") || "NGN",
    defaultCommissionPercent: formData.get("defaultCommissionPercent") || "10",
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid chamber details.",
    };
  }

  const v = parsed.data;
  const baseSlug = slugify(v.name) || "chamber";
  const uniqueSlug = `${baseSlug}-${crypto.randomUUID().slice(0, 6)}`;
  const commissionBps = Math.round(v.defaultCommissionPercent * 100);

  const [created] = await db
    .insert(chambers)
    .values({
      name: v.name,
      slug: uniqueSlug,
      rcNumber: v.rcNumber || null,
      email: v.email,
      phone: v.phone || null,
      address: v.address || null,
      letterheadHeader: v.letterheadHeader || null,
      letterheadFooter: v.letterheadFooter || null,
      bankName: v.bankName || null,
      bankAccountNumber: v.bankAccountNumber || null,
      bankAccountName: v.bankAccountName || null,
      defaultCurrency: v.defaultCurrency,
      defaultCommissionBps: commissionBps,
    })
    .returning();

  await db.insert(chamberMemberships).values({
    chamberId: created.id,
    userId: session.user.id,
    role: "PRINCIPAL",
    isActive: true,
  });

  await withChamberContext(created.id, async (tx) => {
    await tx.insert(auditLogs).values({
      chamberId: created.id,
      actorUserId: session.user.id,
      action: "CHAMBER_CREATED",
      targetTable: "chambers",
      targetId: created.id,
      metadata: { name: created.name, defaultCurrency: created.defaultCurrency },
    });
  });

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_CHAMBER_COOKIE, created.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });

  redirect("/");
}

export async function updateChamberSettingsAction(
  formData: FormData,
): Promise<ActionResult> {
  const ctx = await requireChamberContext();
  assertPermission(ctx.role, "chamber:manage");

  const parsed = chamberSchema.safeParse({
    name: formData.get("name"),
    rcNumber: formData.get("rcNumber"),
    email: formData.get("email"),
    phone: formData.get("phone"),
    address: formData.get("address"),
    letterheadHeader: formData.get("letterheadHeader"),
    letterheadFooter: formData.get("letterheadFooter"),
    bankName: formData.get("bankName"),
    bankAccountNumber: formData.get("bankAccountNumber"),
    bankAccountName: formData.get("bankAccountName"),
    defaultCurrency: formData.get("defaultCurrency") || ctx.chamber.defaultCurrency,
    defaultCommissionPercent:
      formData.get("defaultCommissionPercent") ||
      String(ctx.chamber.defaultCommissionBps / 100),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid chamber settings.",
    };
  }

  const v = parsed.data;
  const commissionBps = Math.round(v.defaultCommissionPercent * 100);

  await db
    .update(chambers)
    .set({
      name: v.name,
      rcNumber: v.rcNumber || null,
      email: v.email,
      phone: v.phone || null,
      address: v.address || null,
      letterheadHeader: v.letterheadHeader || null,
      letterheadFooter: v.letterheadFooter || null,
      bankName: v.bankName || null,
      bankAccountNumber: v.bankAccountNumber || null,
      bankAccountName: v.bankAccountName || null,
      defaultCurrency: v.defaultCurrency,
      defaultCommissionBps: commissionBps,
      updatedAt: new Date(),
    })
    .where(eq(chambers.id, ctx.chamber.id));

  await withChamberContext(ctx.chamber.id, async (tx) => {
    await tx.insert(auditLogs).values({
      chamberId: ctx.chamber.id,
      actorUserId: ctx.user.id,
      action: "CHAMBER_UPDATED",
      targetTable: "chambers",
      targetId: ctx.chamber.id,
      metadata: { name: v.name, defaultCommissionBps: commissionBps },
    });
  });

  revalidatePath("/settings");
  revalidatePath("/");
  return { ok: true };
}
