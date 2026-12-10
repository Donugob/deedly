"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { withChamberContext } from "@/db";
import { auditLogs, clients } from "@/db/schema";
import { assertPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { formStr } from "@/lib/utils";

const clientSchema = z.object({
  clientType: z.enum(["INDIVIDUAL", "CORPORATE", "ESTATE_TRUST"]),
  fullName: z.string().trim().min(2, "Client name is required").max(255),
  email: z.string().trim().email("Invalid email").optional().or(z.literal("")),
  phone: z.string().trim().min(5, "Phone number is required").max(50),
  secondaryPhone: z.string().trim().max(50).optional().or(z.literal("")),
  residentialAddress: z.string().trim().max(500).optional().or(z.literal("")),
  preferredCurrency: z.enum(["NGN", "USD", "GBP", "EUR"]).default("NGN"),
  bankName: z.string().trim().max(120).optional().or(z.literal("")),
  accountNumber: z.string().trim().max(30).optional().or(z.literal("")),
  accountName: z.string().trim().max(255).optional().or(z.literal("")),
  customCommissionPercent: z
    .string()
    .trim()
    .optional()
    .transform((val) => {
      if (!val) return null;
      const n = Number(val);
      if (Number.isNaN(n) || n < 0 || n > 100) return "INVALID" as const;
      return Math.round(n * 100);
    }),
  notes: z.string().trim().max(2000).optional().or(z.literal("")),
});

export type ClientActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string };

export async function createClientAction(
  formData: FormData,
): Promise<ClientActionResult<{ id: string }>> {
  const ctx = await requireChamberContext();
  assertPermission(ctx.role, "client:write", ctx.chamber.rolePermissions);

  const parsed = clientSchema.safeParse({
    clientType: formStr(formData, "clientType") || "INDIVIDUAL",
    fullName: formStr(formData, "fullName"),
    email: formStr(formData, "email"),
    phone: formStr(formData, "phone"),
    secondaryPhone: formStr(formData, "secondaryPhone"),
    residentialAddress: formStr(formData, "residentialAddress"),
    preferredCurrency: (
      formStr(formData, "preferredCurrency") || ctx.chamber.defaultCurrency
    ).trim(),
    bankName: formStr(formData, "bankName"),
    accountNumber: formStr(formData, "accountNumber"),
    accountName: formStr(formData, "accountName"),
    customCommissionPercent: formStr(formData, "customCommissionPercent"),
    notes: formStr(formData, "notes"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid client details.",
    };
  }
  if (parsed.data.customCommissionPercent === "INVALID") {
    return { ok: false, error: "Commission rate must be between 0% and 100%." };
  }
  if (/^\s*\[sample\]/i.test(parsed.data.fullName)) {
    return { ok: false, error: 'Client names cannot start with "[Sample]".' };
  }

  const commissionBps: number | null = parsed.data.customCommissionPercent;
  const v = parsed.data;
  const created = await withChamberContext(ctx.chamber.id, async (tx) => {
    const [row] = await tx
      .insert(clients)
      .values({
        chamberId: ctx.chamber.id,
        clientType: v.clientType,
        fullName: v.fullName,
        email: v.email || null,
        phone: v.phone,
        secondaryPhone: v.secondaryPhone || null,
        residentialAddress: v.residentialAddress || null,
        preferredCurrency: v.preferredCurrency,
        bankName: v.bankName || null,
        accountNumber: v.accountNumber || null,
        accountName: v.accountName || null,
        customCommissionBps: commissionBps,
        notes: v.notes || null,
      })
      .returning();

    await tx.insert(auditLogs).values({
      chamberId: ctx.chamber.id,
      actorUserId: ctx.user.id,
      action: "CLIENT_CREATED",
      targetTable: "clients",
      targetId: row.id,
      metadata: { fullName: row.fullName, clientType: row.clientType },
    });

    return row;
  });

  revalidatePath("/clients");
  revalidatePath("/dashboard");
  return { ok: true, data: { id: created.id } };
}

export async function updateClientAction(
  clientId: string,
  formData: FormData,
): Promise<ClientActionResult> {
  const ctx = await requireChamberContext();
  assertPermission(ctx.role, "client:write", ctx.chamber.rolePermissions);

  const parsed = clientSchema.safeParse({
    clientType: formStr(formData, "clientType") || "INDIVIDUAL",
    fullName: formStr(formData, "fullName"),
    email: formStr(formData, "email"),
    phone: formStr(formData, "phone"),
    secondaryPhone: formStr(formData, "secondaryPhone"),
    residentialAddress: formStr(formData, "residentialAddress"),
    preferredCurrency: (
      formStr(formData, "preferredCurrency") || ctx.chamber.defaultCurrency
    ).trim(),
    bankName: formStr(formData, "bankName"),
    accountNumber: formStr(formData, "accountNumber"),
    accountName: formStr(formData, "accountName"),
    customCommissionPercent: formStr(formData, "customCommissionPercent"),
    notes: formStr(formData, "notes"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid client details.",
    };
  }
  if (parsed.data.customCommissionPercent === "INVALID") {
    return { ok: false, error: "Commission rate must be between 0% and 100%." };
  }
  if (/^\s*\[sample\]/i.test(parsed.data.fullName)) {
    return { ok: false, error: 'Client names cannot start with "[Sample]".' };
  }

  const commissionBps: number | null = parsed.data.customCommissionPercent;
  const v = parsed.data;
  await withChamberContext(ctx.chamber.id, async (tx) => {
    const [updated] = await tx
      .update(clients)
      .set({
        clientType: v.clientType,
        fullName: v.fullName,
        email: v.email || null,
        phone: v.phone,
        secondaryPhone: v.secondaryPhone || null,
        residentialAddress: v.residentialAddress || null,
        preferredCurrency: v.preferredCurrency,
        bankName: v.bankName || null,
        accountNumber: v.accountNumber || null,
        accountName: v.accountName || null,
        customCommissionBps: commissionBps,
        notes: v.notes || null,
        updatedAt: new Date(),
      })
      .where(and(eq(clients.id, clientId), eq(clients.chamberId, ctx.chamber.id)))
      .returning();

    if (!updated) {
      throw new Error("Client not found.");
    }

    await tx.insert(auditLogs).values({
      chamberId: ctx.chamber.id,
      actorUserId: ctx.user.id,
      action: "CLIENT_UPDATED",
      targetTable: "clients",
      targetId: clientId,
      metadata: { fullName: v.fullName },
    });
  });

  revalidatePath("/clients");
  revalidatePath(`/clients/${clientId}`);
  return { ok: true };
}

export async function archiveClientAction(
  clientId: string,
): Promise<ClientActionResult> {
  const ctx = await requireChamberContext();
  assertPermission(ctx.role, "client:archive", ctx.chamber.rolePermissions);

  await withChamberContext(ctx.chamber.id, async (tx) => {
    await tx
      .update(clients)
      .set({ archivedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(clients.id, clientId), eq(clients.chamberId, ctx.chamber.id)));

    await tx.insert(auditLogs).values({
      chamberId: ctx.chamber.id,
      actorUserId: ctx.user.id,
      action: "CLIENT_ARCHIVED",
      targetTable: "clients",
      targetId: clientId,
      metadata: {},
    });
  });

  revalidatePath("/clients");
  revalidatePath("/dashboard");
  return { ok: true };
}
