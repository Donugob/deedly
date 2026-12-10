"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { withChamberContext } from "@/db";
import { auditLogs, units } from "@/db/schema";
import { parseMajorToMinor } from "@/lib/money";
import { assertPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { formStr } from "@/lib/utils";

const unitSchema = z.object({
  propertyId: z.string().uuid(),
  unitLabel: z.string().trim().min(1, "Unit label is required").max(100),
  unitCategory: z.enum(["RESIDENTIAL", "COMMERCIAL", "INDUSTRIAL", "LAND"]),
  currency: z.enum(["NGN", "USD", "GBP", "EUR"]).default("NGN"),
  targetAnnualRent: z.string().trim().optional().or(z.literal("")),
  availabilityOverride: z
    .enum(["NONE", "UNDER_MAINTENANCE", "LITIGATION_HOLD"])
    .default("NONE"),
});

export type UnitActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string };

export async function createUnitAction(
  formData: FormData,
): Promise<UnitActionResult<{ id: string }>> {
  const ctx = await requireChamberContext();
  assertPermission(ctx.role, "unit:write", ctx.chamber.rolePermissions);

  const parsed = unitSchema.safeParse({
    propertyId: formStr(formData, "propertyId"),
    unitLabel: formStr(formData, "unitLabel"),
    unitCategory: formStr(formData, "unitCategory") || "RESIDENTIAL",
    currency: (
      formStr(formData, "currency") || ctx.chamber.defaultCurrency
    ).trim(),
    targetAnnualRent: formStr(formData, "targetAnnualRent"),
    availabilityOverride: formStr(formData, "availabilityOverride") || "NONE",
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid unit details.",
    };
  }

  const v = parsed.data;
  let rentMinor = 0n;
  if (v.targetAnnualRent) {
    try {
      rentMinor = parseMajorToMinor(v.targetAnnualRent);
      if (rentMinor < 0n) {
        return { ok: false, error: "Target rent cannot be negative." };
      }
    } catch {
      return { ok: false, error: "Invalid annual rent format." };
    }
  }

  try {
    const created = await withChamberContext(ctx.chamber.id, async (tx) => {
      const [row] = await tx
        .insert(units)
        .values({
          chamberId: ctx.chamber.id,
          propertyId: v.propertyId,
          unitLabel: v.unitLabel,
          unitCategory: v.unitCategory,
          currency: v.currency,
          targetAnnualRentMinor: rentMinor,
          availabilityOverride: v.availabilityOverride,
        })
        .returning();

      await tx.insert(auditLogs).values({
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        action: "UNIT_CREATED",
        targetTable: "units",
        targetId: row.id,
        metadata: { propertyId: v.propertyId, unitLabel: row.unitLabel },
      });

      return row;
    });

    revalidatePath(`/properties/${v.propertyId}`);
    revalidatePath("/properties");
    revalidatePath("/dashboard");
    return { ok: true, data: { id: created.id } };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("uq_units_property_label")) {
      return {
        ok: false,
        error: `Unit "${v.unitLabel}" already exists on this property.`,
      };
    }
    return { ok: false, error: "Unable to create unit." };
  }
}

export async function updateUnitOverrideAction(
  unitId: string,
  propertyId: string,
  availabilityOverride: "NONE" | "UNDER_MAINTENANCE" | "LITIGATION_HOLD",
): Promise<UnitActionResult> {
  const ctx = await requireChamberContext();
  assertPermission(ctx.role, "unit:write", ctx.chamber.rolePermissions);

  await withChamberContext(ctx.chamber.id, async (tx) => {
    await tx
      .update(units)
      .set({ availabilityOverride, updatedAt: new Date() })
      .where(and(eq(units.id, unitId), eq(units.chamberId, ctx.chamber.id)));

    await tx.insert(auditLogs).values({
      chamberId: ctx.chamber.id,
      actorUserId: ctx.user.id,
      action: "UNIT_OVERRIDE_UPDATED",
      targetTable: "units",
      targetId: unitId,
      metadata: { availabilityOverride },
    });
  });

  revalidatePath(`/properties/${propertyId}`);
  revalidatePath("/dashboard");
  return { ok: true };
}

const updateUnitSchema = z.object({
  unitLabel: z.string().trim().min(1, "Unit label is required").max(100),
  unitCategory: z.enum(["RESIDENTIAL", "COMMERCIAL", "INDUSTRIAL", "LAND"]),
  targetAnnualRent: z.string().trim().optional().or(z.literal("")),
});

export async function updateUnitAction(
  unitId: string,
  propertyId: string,
  formData: FormData,
): Promise<UnitActionResult> {
  const ctx = await requireChamberContext();
  assertPermission(ctx.role, "unit:write", ctx.chamber.rolePermissions);

  const parsed = updateUnitSchema.safeParse({
    unitLabel: formStr(formData, "unitLabel"),
    unitCategory: formStr(formData, "unitCategory") || "RESIDENTIAL",
    targetAnnualRent: formStr(formData, "targetAnnualRent"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid unit details.",
    };
  }

  let rentMinor = 0n;
  if (parsed.data.targetAnnualRent) {
    try {
      rentMinor = parseMajorToMinor(parsed.data.targetAnnualRent);
      if (rentMinor < 0n) {
        return { ok: false, error: "Target rent cannot be negative." };
      }
    } catch {
      return { ok: false, error: "Invalid annual rent format." };
    }
  }

  try {
    const updated = await withChamberContext(ctx.chamber.id, async (tx) => {
      const [row] = await tx
        .update(units)
        .set({
          unitLabel: parsed.data.unitLabel,
          unitCategory: parsed.data.unitCategory,
          targetAnnualRentMinor: rentMinor,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(units.id, unitId),
            eq(units.propertyId, propertyId),
            eq(units.chamberId, ctx.chamber.id),
          ),
        )
        .returning();

      if (!row) return null;

      await tx.insert(auditLogs).values({
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        action: "UNIT_UPDATED",
        targetTable: "units",
        targetId: unitId,
        metadata: { propertyId, unitLabel: row.unitLabel },
      });

      return row;
    });

    if (!updated) {
      return { ok: false, error: "Unit not found." };
    }

    revalidatePath(`/properties/${propertyId}`);
    revalidatePath("/properties");
    revalidatePath("/dashboard");
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("uq_units_property_label")) {
      return {
        ok: false,
        error: `Unit "${parsed.data.unitLabel}" already exists on this property.`,
      };
    }
    return { ok: false, error: "Unable to update unit." };
  }
}
