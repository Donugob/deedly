"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { withChamberContext } from "@/db";
import {
  auditLogs,
  clients,
  ledgerEntries,
  properties,
  rentCycles,
  tenancies,
  tenants,
  units,
} from "@/db/schema";
import { TENANCY_TYPES, todayIsoUtc } from "@/lib/dates";
import { sendEmail } from "@/lib/email";
import { renderTenantRentReminderEmail } from "@/lib/email-templates";
import { formatMinorUnits, parseMajorToMinor } from "@/lib/money";
import { checkRateLimit } from "@/lib/rate-limit";
import { assertPermission, hasPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { formStr } from "@/lib/utils";
import { assignTenancy, openNextRentCycle } from "./service";

const assignTenancySchema = z.object({
  unitId: z.string().uuid("Select a valid unit"),
  tenantFullName: z.string().trim().min(2, "Tenant full name is required").max(255),
  tenantPhone: z.string().trim().min(5, "Tenant phone number is required").max(50),
  tenantWhatsapp: z.string().trim().max(50).optional().or(z.literal("")),
  tenantEmail: z.string().trim().email("Invalid email").optional().or(z.literal("")),
  occupationOrBusiness: z.string().trim().max(255).optional().or(z.literal("")),
  guarantorName: z.string().trim().max(255).optional().or(z.literal("")),
  guarantorPhone: z.string().trim().max(50).optional().or(z.literal("")),
  idType: z.string().trim().max(50).optional().or(z.literal("")),
  idNumber: z.string().trim().max(100).optional().or(z.literal("")),
  tenancyType: z.enum(TENANCY_TYPES),
  agreedRent: z.string().trim().min(1, "Agreed rent is required"),
  serviceCharge: z.string().trim().optional().or(z.literal("")),
  cautionDeposit: z.string().trim().optional().or(z.literal("")),
  agencyFee: z.string().trim().optional().or(z.literal("")),
  legalFee: z.string().trim().optional().or(z.literal("")),
  cautionDepositCollected: z.boolean().default(false),
  serviceChargeCollected: z.boolean().default(false),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Valid start date required"),
  customEndDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("")),
  nextRentReviewDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("")),
  paymentMethod: z.string().trim().max(50).optional().or(z.literal("")),
  bankReference: z.string().trim().max(120).optional().or(z.literal("")),
});

export type TenancyActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string };

function parseOptionalMoney(raw?: string): bigint {
  if (!raw || !raw.trim()) return 0n;
  const val = parseMajorToMinor(raw);
  if (val < 0n) throw new Error("Monetary amounts cannot be negative.");
  return val;
}

export async function assignTenancyAction(
  formData: FormData,
): Promise<TenancyActionResult<{ tenancyId: string }>> {
  const ctx = await requireChamberContext();
  assertPermission(ctx.role, "tenancy:write", ctx.chamber.rolePermissions);

  const parsed = assignTenancySchema.safeParse({
    unitId: formStr(formData, "unitId"),
    tenantFullName: formStr(formData, "tenantFullName"),
    tenantPhone: formStr(formData, "tenantPhone"),
    tenantWhatsapp: formStr(formData, "tenantWhatsapp"),
    tenantEmail: formStr(formData, "tenantEmail"),
    occupationOrBusiness: formStr(formData, "occupationOrBusiness"),
    guarantorName: formStr(formData, "guarantorName"),
    guarantorPhone: formStr(formData, "guarantorPhone"),
    idType: formStr(formData, "idType"),
    idNumber: formStr(formData, "idNumber"),
    tenancyType: formStr(formData, "tenancyType") || "YEARLY",
    agreedRent: formStr(formData, "agreedRent"),
    serviceCharge: formStr(formData, "serviceCharge"),
    cautionDeposit: formStr(formData, "cautionDeposit"),
    agencyFee: formStr(formData, "agencyFee"),
    legalFee: formStr(formData, "legalFee"),
    cautionDepositCollected: formData.get("cautionDepositCollected") === "on",
    serviceChargeCollected: formData.get("serviceChargeCollected") === "on",
    startDate: formStr(formData, "startDate"),
    customEndDate: formStr(formData, "customEndDate"),
    nextRentReviewDate: formStr(formData, "nextRentReviewDate"),
    paymentMethod: formStr(formData, "paymentMethod"),
    bankReference: formStr(formData, "bankReference"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid tenancy details.",
    };
  }

  const v = parsed.data;
  let agreedRentMinor: bigint;
  let serviceChargeMinor: bigint;
  let cautionDepositMinor: bigint;
  let agencyFeeMinor: bigint;
  let legalFeeMinor: bigint;

  try {
    agreedRentMinor = parseMajorToMinor(v.agreedRent);
    if (agreedRentMinor <= 0n) {
      return { ok: false, error: "Agreed rent must be greater than zero." };
    }
    serviceChargeMinor = parseOptionalMoney(v.serviceCharge);
    cautionDepositMinor = parseOptionalMoney(v.cautionDeposit);
    agencyFeeMinor = parseOptionalMoney(v.agencyFee);
    legalFeeMinor = parseOptionalMoney(v.legalFee);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Invalid monetary amount.",
    };
  }

  try {
    const result = await withChamberContext(ctx.chamber.id, (tx) =>
      assignTenancy(tx, {
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        unitId: v.unitId,
        newTenant: {
          fullName: v.tenantFullName,
          phone: v.tenantPhone,
          whatsappPhone: v.tenantWhatsapp || null,
          email: v.tenantEmail || null,
          occupationOrBusiness: v.occupationOrBusiness || null,
          guarantorName: v.guarantorName || null,
          guarantorPhone: v.guarantorPhone || null,
          idType: v.idType || null,
          idNumber: v.idNumber || null,
        },
        tenancyType: v.tenancyType,
        agreedRentMinor,
        serviceChargeMinor,
        cautionDepositMinor,
        agencyFeeMinor,
        legalFeeMinor,
        cautionDepositCollected: v.cautionDepositCollected,
        serviceChargeCollected: v.serviceChargeCollected,
        startDate: v.startDate,
        customEndDate: v.customEndDate || undefined,
        nextRentReviewDate: v.nextRentReviewDate || null,
        paymentMethod: v.paymentMethod || null,
        bankReference: v.bankReference || null,
      }),
    );

    revalidatePath("/tenancies");
    revalidatePath("/properties");
    revalidatePath("/ledger");
    revalidatePath("/dashboard");
    return { ok: true, data: { tenancyId: result.tenancyId } };
  } catch (err) {
    const e = err as { message?: string; cause?: { message?: string } };
    const msg = e.cause?.message ?? e.message ?? "";
    if (msg.includes("idx_one_live_tenancy_per_unit")) {
      return {
        ok: false,
        error: "This unit already has an active tenancy. Terminate or archive it first.",
      };
    }
    return { ok: false, error: msg || "Unable to assign tenancy." };
  }
}

const updateTenantLeaseSchema = z.object({
  tenantFullName: z
    .string()
    .trim()
    .min(2, "Tenant full name is required")
    .max(255),
  tenantPhone: z.string().trim().min(5, "Phone number is required").max(50),
  tenantWhatsapp: z.string().trim().max(50).optional().or(z.literal("")),
  tenantEmail: z
    .string()
    .trim()
    .email("Enter a valid email address")
    .optional()
    .or(z.literal("")),
  occupationOrBusiness: z
    .string()
    .trim()
    .max(255)
    .optional()
    .or(z.literal("")),
  guarantorName: z.string().trim().max(255).optional().or(z.literal("")),
  guarantorPhone: z.string().trim().max(50).optional().or(z.literal("")),
  idType: z.string().trim().max(50).optional().or(z.literal("")),
  idNumber: z.string().trim().max(100).optional().or(z.literal("")),
  agreedRent: z.string().trim().min(1, "Agreed rent is required"),
  nextRentReviewDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid review date")
    .optional()
    .or(z.literal("")),
});

export async function updateTenantAndLeaseAction(
  tenancyId: string,
  formData: FormData,
): Promise<TenancyActionResult> {
  const ctx = await requireChamberContext();
  assertPermission(ctx.role, "tenancy:write", ctx.chamber.rolePermissions);

  const parsed = updateTenantLeaseSchema.safeParse({
    tenantFullName: formStr(formData, "tenantFullName"),
    tenantPhone: formStr(formData, "tenantPhone"),
    tenantWhatsapp: formStr(formData, "tenantWhatsapp"),
    tenantEmail: formStr(formData, "tenantEmail"),
    occupationOrBusiness: formStr(formData, "occupationOrBusiness"),
    guarantorName: formStr(formData, "guarantorName"),
    guarantorPhone: formStr(formData, "guarantorPhone"),
    idType: formStr(formData, "idType"),
    idNumber: formStr(formData, "idNumber"),
    agreedRent: formStr(formData, "agreedRent"),
    nextRentReviewDate: formStr(formData, "nextRentReviewDate"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid tenant or lease details.",
    };
  }

  let agreedRentMinor: bigint;
  try {
    agreedRentMinor = parseMajorToMinor(parsed.data.agreedRent);
    if (agreedRentMinor <= 0n) {
      return { ok: false, error: "Agreed rent must be greater than zero." };
    }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Invalid rent amount.",
    };
  }

  const v = parsed.data;

  try {
    const updated = await withChamberContext(ctx.chamber.id, async (tx) => {
      const [existing] = await tx
        .select()
        .from(tenancies)
        .where(
          and(
            eq(tenancies.id, tenancyId),
            eq(tenancies.chamberId, ctx.chamber.id),
          ),
        )
        .limit(1);

      if (!existing) return null;

      await tx
        .update(tenants)
        .set({
          fullName: v.tenantFullName,
          phone: v.tenantPhone,
          whatsappPhone: v.tenantWhatsapp || null,
          email: v.tenantEmail || null,
          occupationOrBusiness: v.occupationOrBusiness || null,
          guarantorName: v.guarantorName || null,
          guarantorPhone: v.guarantorPhone || null,
          idType: v.idType || null,
          idNumber: v.idNumber || null,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(tenants.id, existing.tenantId),
            eq(tenants.chamberId, ctx.chamber.id),
          ),
        );

      await tx
        .update(tenancies)
        .set({
          agreedRentMinor,
          nextRentReviewDate: v.nextRentReviewDate || null,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(tenancies.id, tenancyId),
            eq(tenancies.chamberId, ctx.chamber.id),
          ),
        );

      // If agreed rent changed and the current OPEN cycle has 0 rent payments logged, sync rentDueMinor
      if (agreedRentMinor !== existing.agreedRentMinor) {
        const [openCycle] = await tx
          .select()
          .from(rentCycles)
          .where(
            and(
              eq(rentCycles.tenancyId, tenancyId),
              eq(rentCycles.chamberId, ctx.chamber.id),
              eq(rentCycles.status, "OPEN"),
            ),
          )
          .limit(1);

        if (openCycle) {
          const existingPayments = await tx
            .select({ id: ledgerEntries.id })
            .from(ledgerEntries)
            .where(
              and(
                eq(ledgerEntries.chamberId, ctx.chamber.id),
                eq(ledgerEntries.rentCycleId, openCycle.id),
                eq(ledgerEntries.entryType, "RENT_PAYMENT"),
              ),
            )
            .limit(1);

          if (existingPayments.length === 0) {
            await tx
              .update(rentCycles)
              .set({ rentDueMinor: agreedRentMinor, updatedAt: new Date() })
              .where(
                and(
                  eq(rentCycles.id, openCycle.id),
                  eq(rentCycles.chamberId, ctx.chamber.id),
                ),
              );
          }
        }
      }

      await tx.insert(auditLogs).values({
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        action: "TENANCY_UPDATED",
        targetTable: "tenancies",
        targetId: tenancyId,
        metadata: { fullName: v.tenantFullName },
      });

      return existing;
    });

    if (!updated) {
      return { ok: false, error: "Tenancy not found." };
    }

    revalidatePath(`/tenancies/${tenancyId}`);
    revalidatePath("/tenancies");
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to update tenant details.",
    };
  }
}

export async function terminateTenancyAction(
  tenancyId: string,
  moveOutDate: string,
  reason: string,
): Promise<TenancyActionResult> {
  const ctx = await requireChamberContext();
  assertPermission(ctx.role, "tenancy:write", ctx.chamber.rolePermissions);

  const cleanDate = moveOutDate.trim();
  const cleanReason = reason.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    return { ok: false, error: "Enter a valid move-out date." };
  }
  if (cleanReason.length < 3) {
    return {
      ok: false,
      error: "Provide a short reason (e.g., Lease ended, Tenant moved out).",
    };
  }

  try {
    const terminated = await withChamberContext(ctx.chamber.id, async (tx) => {
      const [existing] = await tx
        .select()
        .from(tenancies)
        .where(
          and(
            eq(tenancies.id, tenancyId),
            eq(tenancies.chamberId, ctx.chamber.id),
          ),
        )
        .limit(1);

      if (!existing) return null;
      if (existing.status === "TERMINATED") return existing;

      await tx
        .update(tenancies)
        .set({
          status: "TERMINATED",
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(tenancies.id, tenancyId),
            eq(tenancies.chamberId, ctx.chamber.id),
          ),
        );

      await tx
        .update(rentCycles)
        .set({
          status: "TERMINATED",
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(rentCycles.tenancyId, tenancyId),
            eq(rentCycles.chamberId, ctx.chamber.id),
            inArray(rentCycles.status, ["OPEN", "PARTIALLY_PAID"]),
          ),
        );

      await tx.insert(auditLogs).values({
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        action: "TENANCY_TERMINATED",
        targetTable: "tenancies",
        targetId: tenancyId,
        metadata: { moveOutDate: cleanDate, reason: cleanReason },
      });

      return existing;
    });

    if (!terminated) {
      return { ok: false, error: "Tenancy not found." };
    }

    revalidatePath(`/tenancies/${tenancyId}`);
    revalidatePath("/tenancies");
    revalidatePath("/properties");
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to end tenancy.",
    };
  }
}

export async function emailTenantRentReminderAction(
  tenancyId: string,
  recipientEmail: string,
): Promise<{ ok: true; message?: string } | { ok: false; error: string }> {
  const ctx = await requireChamberContext();
  const canRemind =
    hasPermission(ctx.role, "tenancy:write", ctx.chamber.rolePermissions) ||
    hasPermission(ctx.role, "notice:draft", ctx.chamber.rolePermissions) ||
    hasPermission(ctx.role, "payment:log", ctx.chamber.rolePermissions);
  if (!canRemind) {
    return {
      ok: false,
      error: "You do not have permission to send rent reminders.",
    };
  }

  if (!z.string().uuid().safeParse(tenancyId).success) {
    return { ok: false, error: "Invalid tenancy identifier." };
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
    const row = await withChamberContext(ctx.chamber.id, async (tx) => {
      const [found] = await tx
        .select({
          tenancy: tenancies,
          tenant: tenants,
          unit: units,
          property: properties,
          client: clients,
        })
        .from(tenancies)
        .innerJoin(
          tenants,
          and(
            eq(tenants.id, tenancies.tenantId),
            eq(tenants.chamberId, tenancies.chamberId),
          ),
        )
        .innerJoin(
          units,
          and(
            eq(units.id, tenancies.unitId),
            eq(units.chamberId, tenancies.chamberId),
          ),
        )
        .innerJoin(
          properties,
          and(
            eq(properties.id, units.propertyId),
            eq(properties.chamberId, units.chamberId),
          ),
        )
        .innerJoin(
          clients,
          and(
            eq(clients.id, properties.clientId),
            eq(clients.chamberId, properties.chamberId),
          ),
        )
        .where(
          and(
            eq(tenancies.id, tenancyId),
            eq(tenancies.chamberId, ctx.chamber.id),
          ),
        )
        .limit(1);
      return found ?? null;
    });

    if (!row) {
      return { ok: false, error: "Tenancy not found." };
    }

    const today = todayIsoUtc();
    const isOverdue = row.tenancy.currentCycleEnd < today;
    const rendered = renderTenantRentReminderEmail({
      chamberName: ctx.chamber.name,
      landlordName: row.client.fullName,
      tenantName: row.tenant.fullName,
      propertyTitle: row.property.title,
      unitLabel: row.unit.unitLabel,
      rentFormatted: formatMinorUnits(
        row.tenancy.agreedRentMinor,
        row.tenancy.currency,
      ),
      dueDate: row.tenancy.currentCycleEnd,
      isOverdue,
      bankName: ctx.chamber.bankName,
      bankAccountNumber: ctx.chamber.bankAccountNumber,
      bankAccountName: ctx.chamber.bankAccountName,
    });

    const result = await sendEmail({
      to: emailParsed.data,
      replyTo: ctx.chamber.email,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      tags: ["rent-reminder"],
    });

    if (!result.sent) {
      return {
        ok: false,
        error:
          result.skippedReason ||
          "Email delivery is not configured yet. Configure SENDBYTE_API_KEY to send reminders.",
      };
    }

    await withChamberContext(ctx.chamber.id, async (tx) => {
      await tx.insert(auditLogs).values({
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        action: "RENT_REMINDER_EMAILED",
        targetTable: "tenancies",
        targetId: row.tenancy.id,
        metadata: {
          recipientEmail: emailParsed.data,
          dueDate: row.tenancy.currentCycleEnd,
          isOverdue,
          emailId: result.id ?? null,
        },
      });
    });

    return {
      ok: true,
      message: `Rent reminder emailed to ${emailParsed.data}.`,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Unable to send rent reminder.",
    };
  }
}

export async function openNextRentCycleAction(
  tenancyId: string,
  formData: FormData,
): Promise<
  | { ok: true; cycleNumber: number; periodStart: string; periodEnd: string }
  | { ok: false; error: string }
> {
  const ctx = await requireChamberContext();
  const canRenew =
    hasPermission(ctx.role, "tenancy:write", ctx.chamber.rolePermissions) ||
    hasPermission(ctx.role, "payment:log", ctx.chamber.rolePermissions);
  if (!canRenew) {
    return {
      ok: false,
      error: "You do not have permission to renew or open rent cycles.",
    };
  }

  const agreedRentMajor = formStr(formData, "agreedRentMajor").trim();
  const customPeriodEnd = formStr(formData, "customPeriodEnd").trim();
  const reason = formStr(formData, "reason").trim();

  if (customPeriodEnd && !/^\d{4}-\d{2}-\d{2}$/.test(customPeriodEnd)) {
    return { ok: false, error: "Enter a valid cycle end date." };
  }

  let newAgreedRentMinor: bigint | undefined;
  if (agreedRentMajor) {
    try {
      newAgreedRentMinor = parseMajorToMinor(agreedRentMajor);
    } catch (err) {
      return {
        ok: false,
        error: (err as Error).message || "Invalid renewal rent amount.",
      };
    }
  }

  try {
    const res = await withChamberContext(ctx.chamber.id, (tx) =>
      openNextRentCycle(tx, {
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        tenancyId,
        newAgreedRentMinor,
        customPeriodEnd: customPeriodEnd || null,
        reason: reason || "Manual lease renewal",
      }),
    );

    revalidatePath(`/tenancies/${tenancyId}`);
    revalidatePath("/tenancies");
    revalidatePath("/dashboard");
    return {
      ok: true,
      cycleNumber: res.cycle.cycleNumber,
      periodStart: res.cycle.periodStart,
      periodEnd: res.cycle.periodEnd,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to open the next rent cycle.",
    };
  }
}
