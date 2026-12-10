"use server";

import { and, count, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db, withChamberContext } from "@/db";
import { auditLogs, chamberMemberships, chambers } from "@/db/schema";
import { resolveAppUrl, sendEmail } from "@/lib/email";
import { renderChamberWelcomeEmail } from "@/lib/email-templates";
import { validateChamberLogoDataUrl } from "@/lib/logo-validation";
import { checkRateLimit } from "@/lib/rate-limit";
import { assertPermission } from "@/lib/rbac";
import {
  ACTIVE_CHAMBER_COOKIE,
  requireChamberContext,
  requireSession,
} from "@/lib/session";
import { formStr, slugify } from "@/lib/utils";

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
  if (!session.user.emailVerified) {
    return {
      ok: false,
      error: "Please confirm your email address before creating a chamber.",
    };
  }

  const rl = await checkRateLimit({
    key: `chamber-create:${session.user.id}`,
    windowSeconds: 3600,
    max: 3,
  });
  if (!rl.allowed) {
    return {
      ok: false,
      error: "Too many chambers created recently. Please wait before creating another.",
    };
  }

  const [owned] = await db
    .select({ total: count() })
    .from(chamberMemberships)
    .innerJoin(chambers, eq(chamberMemberships.chamberId, chambers.id))
    .where(
      and(
        eq(chamberMemberships.userId, session.user.id),
        eq(chamberMemberships.role, "PRINCIPAL"),
        eq(chamberMemberships.isActive, true),
        isNull(chambers.archivedAt),
      ),
    );
  if ((owned?.total ?? 0) >= 5) {
    return {
      ok: false,
      error: "You have reached the maximum number of active chambers per account.",
    };
  }
  const parsed = chamberSchema.safeParse({
    name: formStr(formData, "name"),
    rcNumber: formStr(formData, "rcNumber"),
    email: formStr(formData, "email"),
    phone: formStr(formData, "phone"),
    address: formStr(formData, "address"),
    letterheadHeader: formStr(formData, "letterheadHeader"),
    letterheadFooter: formStr(formData, "letterheadFooter"),
    bankName: formStr(formData, "bankName"),
    bankAccountNumber: formStr(formData, "bankAccountNumber"),
    bankAccountName: formStr(formData, "bankAccountName"),
    defaultCurrency: (formStr(formData, "defaultCurrency") || "NGN").trim(),
    defaultCommissionPercent: formStr(formData, "defaultCommissionPercent") || "10",
  });

  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue?.path?.length ? `${issue.path.join(".")}: ` : "";
    return {
      ok: false,
      error: issue ? `${field}${issue.message}` : "Invalid chamber details.",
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

  // Best-effort workspace welcome email (never blocks onboarding)
  try {
    const welcome = renderChamberWelcomeEmail({
      principalName: session.user.name || "Counsel",
      chamberName: created.name,
      dashboardUrl: `${resolveAppUrl()}/dashboard`,
    });
    const res = await sendEmail({
      to: session.user.email,
      subject: welcome.subject,
      html: welcome.html,
      text: welcome.text,
      tags: ["chamber-welcome"],
    });
    if (!res.sent) {
      console.warn(
        "[Deedly] Chamber welcome email skipped:",
        res.skippedReason,
      );
    }
  } catch (err) {
    console.error(
      "[Deedly] Chamber welcome email failed:",
      err instanceof Error ? err.message : String(err),
    );
  }

  redirect("/dashboard");
}

export async function updateChamberSettingsAction(
  formData: FormData,
): Promise<ActionResult> {
  const ctx = await requireChamberContext();
  assertPermission(ctx.role, "chamber:manage");

  const parsed = chamberSchema.safeParse({
    name: formStr(formData, "name"),
    rcNumber: formStr(formData, "rcNumber"),
    email: formStr(formData, "email"),
    phone: formStr(formData, "phone"),
    address: formStr(formData, "address"),
    letterheadHeader: formStr(formData, "letterheadHeader"),
    letterheadFooter: formStr(formData, "letterheadFooter"),
    bankName: formStr(formData, "bankName"),
    bankAccountNumber: formStr(formData, "bankAccountNumber"),
    bankAccountName: formStr(formData, "bankAccountName"),
    defaultCurrency: (
      formStr(formData, "defaultCurrency") || ctx.chamber.defaultCurrency
    ).trim(),
    defaultCommissionPercent:
      formStr(formData, "defaultCommissionPercent") ||
      String(ctx.chamber.defaultCommissionBps / 100),
  });

  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue?.path?.length ? `${issue.path.join(".")}: ` : "";
    return {
      ok: false,
      error: issue ? `${field}${issue.message}` : "Invalid chamber settings.",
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
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function switchChamberAction(
  chamberId: string,
): Promise<ActionResult> {
  const session = await requireSession();
  const parsedId = z
    .string()
    .uuid("Invalid chamber identifier.")
    .safeParse(chamberId);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid chamber selection." };
  }

  const [membership] = await db
    .select({ id: chamberMemberships.id })
    .from(chamberMemberships)
    .innerJoin(chambers, eq(chamberMemberships.chamberId, chambers.id))
    .where(
      and(
        eq(chamberMemberships.userId, session.user.id),
        eq(chamberMemberships.chamberId, parsedId.data),
        eq(chamberMemberships.isActive, true),
        isNull(chambers.archivedAt),
      ),
    )
    .limit(1);

  if (!membership) {
    return {
      ok: false,
      error: "You do not have active access to that chamber.",
    };
  }

  const cookieStore = await cookies();
  cookieStore.set(ACTIVE_CHAMBER_COOKIE, parsedId.data, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function uploadChamberLogoAction(
  dataUrl: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await requireChamberContext();
  assertPermission(ctx.role, "chamber:manage", ctx.chamber.rolePermissions);

  const validated = validateChamberLogoDataUrl(dataUrl);
  if (!validated.ok) {
    return validated;
  }

  try {
    await db
      .update(chambers)
      .set({
        logoUrl: validated.dataUrl,
        updatedAt: new Date(),
      })
      .where(eq(chambers.id, ctx.chamber.id));

    await withChamberContext(ctx.chamber.id, async (tx) => {
      await tx.insert(auditLogs).values({
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        action: "CHAMBER_LOGO_UPDATED",
        targetTable: "chambers",
        targetId: ctx.chamber.id,
        metadata: { action: "uploaded" },
      });
    });

    revalidatePath("/settings");
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Unable to save chamber logo.",
    };
  }
}

export async function removeChamberLogoAction(): Promise<
  { ok: true } | { ok: false; error: string }
> {
  const ctx = await requireChamberContext();
  assertPermission(ctx.role, "chamber:manage", ctx.chamber.rolePermissions);

  try {
    await db
      .update(chambers)
      .set({
        logoUrl: null,
        updatedAt: new Date(),
      })
      .where(eq(chambers.id, ctx.chamber.id));

    await withChamberContext(ctx.chamber.id, async (tx) => {
      await tx.insert(auditLogs).values({
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        action: "CHAMBER_LOGO_UPDATED",
        targetTable: "chambers",
        targetId: ctx.chamber.id,
        metadata: { action: "removed" },
      });
    });

    revalidatePath("/settings");
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Unable to remove chamber logo.",
    };
  }
}
