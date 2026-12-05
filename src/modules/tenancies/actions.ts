"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { withChamberContext } from "@/db";
import { TENANCY_TYPES } from "@/lib/dates";
import { parseMajorToMinor } from "@/lib/money";
import { assertPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { formStr } from "@/lib/utils";
import { assignTenancy } from "./service";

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
  assertPermission(ctx.role, "tenancy:write");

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
