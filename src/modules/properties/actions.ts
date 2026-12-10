"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { withChamberContext } from "@/db";
import { auditLogs, properties, units } from "@/db/schema";
import { parseMajorToMinor } from "@/lib/money";
import { assertPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { formStr } from "@/lib/utils";

const SINGLE_UNIT_PROPERTY_TYPES = new Set([
  "DUPLEX",
  "BUNGALOW",
  "WAREHOUSE",
  "BARE_LAND",
]);

const DEFAULT_UNIT_CATEGORY: Record<string, "RESIDENTIAL" | "COMMERCIAL" | "INDUSTRIAL" | "LAND"> = {
  DUPLEX: "RESIDENTIAL",
  BUNGALOW: "RESIDENTIAL",
  BLOCK_OF_FLATS: "RESIDENTIAL",
  COMMERCIAL_PLAZA: "COMMERCIAL",
  WAREHOUSE: "INDUSTRIAL",
  BARE_LAND: "LAND",
};

const propertySchema = z.object({
  clientId: z.string().uuid("Select a valid client"),
  title: z.string().trim().min(2, "Property title is required").max(255),
  propertyType: z.enum([
    "BLOCK_OF_FLATS",
    "DUPLEX",
    "BUNGALOW",
    "COMMERCIAL_PLAZA",
    "WAREHOUSE",
    "BARE_LAND",
  ]),
  addressLine: z.string().trim().min(3, "Street address is required").max(500),
  lga: z.string().trim().max(100).optional().or(z.literal("")),
  city: z.string().trim().min(2, "City is required").max(100),
  state: z.string().trim().min(2, "State is required").max(100),
  titleDocumentType: z.string().trim().max(100).optional().or(z.literal("")),
  titleRegistrationDetails: z.string().trim().max(255).optional().or(z.literal("")),
  surveyPlanNumber: z.string().trim().max(100).optional().or(z.literal("")),
  defaultUnitRent: z.string().trim().optional().or(z.literal("")),
  notes: z.string().trim().max(2000).optional().or(z.literal("")),
});

export type PropertyActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string };

export async function createPropertyAction(
  formData: FormData,
): Promise<PropertyActionResult<{ id: string }>> {
  const ctx = await requireChamberContext();
  assertPermission(ctx.role, "property:write", ctx.chamber.rolePermissions);

  const parsed = propertySchema.safeParse({
    clientId: formStr(formData, "clientId"),
    title: formStr(formData, "title"),
    propertyType: formStr(formData, "propertyType"),
    addressLine: formStr(formData, "addressLine"),
    lga: formStr(formData, "lga"),
    city: formStr(formData, "city"),
    state: formStr(formData, "state"),
    titleDocumentType: formStr(formData, "titleDocumentType"),
    titleRegistrationDetails: formStr(formData, "titleRegistrationDetails"),
    surveyPlanNumber: formStr(formData, "surveyPlanNumber"),
    defaultUnitRent: formStr(formData, "defaultUnitRent"),
    notes: formStr(formData, "notes"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid property details.",
    };
  }

  const v = parsed.data;
  let targetRentMinor = 0n;
  if (v.defaultUnitRent) {
    try {
      targetRentMinor = parseMajorToMinor(v.defaultUnitRent);
      if (targetRentMinor < 0n) {
        return { ok: false, error: "Annual rent cannot be negative." };
      }
    } catch {
      return { ok: false, error: "Invalid target annual rent format." };
    }
  }

  const created = await withChamberContext(ctx.chamber.id, async (tx) => {
    const [prop] = await tx
      .insert(properties)
      .values({
        chamberId: ctx.chamber.id,
        clientId: v.clientId,
        title: v.title,
        propertyType: v.propertyType,
        addressLine: v.addressLine,
        lga: v.lga || null,
        city: v.city,
        state: v.state,
        titleDocumentType: v.titleDocumentType || null,
        titleRegistrationDetails: v.titleRegistrationDetails || null,
        surveyPlanNumber: v.surveyPlanNumber || null,
        notes: v.notes || null,
      })
      .returning();

    // Domain invariant: standalone properties automatically receive 1 default Unit
    if (SINGLE_UNIT_PROPERTY_TYPES.has(v.propertyType)) {
      await tx.insert(units).values({
        chamberId: ctx.chamber.id,
        propertyId: prop.id,
        unitLabel: "Main Premises",
        unitCategory: DEFAULT_UNIT_CATEGORY[v.propertyType] ?? "RESIDENTIAL",
        currency: ctx.chamber.defaultCurrency,
        targetAnnualRentMinor: targetRentMinor,
      });
    } else {
      const rawUnitsJson = formStr(formData, "initialUnitsJson");
      if (rawUnitsJson) {
        try {
          const parsedUnits = JSON.parse(rawUnitsJson) as Array<{
            unitLabel?: string;
            targetAnnualRent?: string;
          }>;
          if (Array.isArray(parsedUnits) && parsedUnits.length > 0) {
            const seen = new Set<string>();
            const toInsert: Array<typeof units.$inferInsert> = [];
            for (const item of parsedUnits.slice(0, 50)) {
              const label = String(item?.unitLabel ?? "").trim().slice(0, 100);
              if (!label) continue;
              const key = label.toLowerCase();
              if (seen.has(key)) continue;
              seen.add(key);

              let rentMinor = 0n;
              const rawRent = String(item?.targetAnnualRent ?? "").trim();
              if (rawRent) {
                try {
                  const parsedRent = parseMajorToMinor(rawRent);
                  if (parsedRent >= 0n) rentMinor = parsedRent;
                } catch {
                  // ignore malformed optional unit rent
                }
              }

              toInsert.push({
                chamberId: ctx.chamber.id,
                propertyId: prop.id,
                unitLabel: label,
                unitCategory:
                  DEFAULT_UNIT_CATEGORY[v.propertyType] ?? "RESIDENTIAL",
                currency: ctx.chamber.defaultCurrency,
                targetAnnualRentMinor: rentMinor,
              });
            }
            if (toInsert.length > 0) {
              await tx.insert(units).values(toInsert);
            }
          }
        } catch {
          // ignore malformed optional initialUnitsJson
        }
      }
    }

    await tx.insert(auditLogs).values({
      chamberId: ctx.chamber.id,
      actorUserId: ctx.user.id,
      action: "PROPERTY_CREATED",
      targetTable: "properties",
      targetId: prop.id,
      metadata: { title: prop.title, propertyType: prop.propertyType },
    });

    return prop;
  });

  revalidatePath("/properties");
  revalidatePath(`/clients/${v.clientId}`);
  revalidatePath("/dashboard");
  return { ok: true, data: { id: created.id } };
}

export async function updatePropertyAction(
  propertyId: string,
  formData: FormData,
): Promise<PropertyActionResult> {
  const ctx = await requireChamberContext();
  assertPermission(ctx.role, "property:write", ctx.chamber.rolePermissions);

  const parsed = propertySchema.safeParse({
    clientId: formStr(formData, "clientId"),
    title: formStr(formData, "title"),
    propertyType: formStr(formData, "propertyType"),
    addressLine: formStr(formData, "addressLine"),
    lga: formStr(formData, "lga"),
    city: formStr(formData, "city"),
    state: formStr(formData, "state"),
    titleDocumentType: formStr(formData, "titleDocumentType"),
    titleRegistrationDetails: formStr(formData, "titleRegistrationDetails"),
    surveyPlanNumber: formStr(formData, "surveyPlanNumber"),
    defaultUnitRent: "",
    notes: formStr(formData, "notes"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid property details.",
    };
  }

  const v = parsed.data;
  const updated = await withChamberContext(ctx.chamber.id, async (tx) => {
    const [row] = await tx
      .update(properties)
      .set({
        clientId: v.clientId,
        title: v.title,
        propertyType: v.propertyType,
        addressLine: v.addressLine,
        lga: v.lga || null,
        city: v.city,
        state: v.state,
        titleDocumentType: v.titleDocumentType || null,
        titleRegistrationDetails: v.titleRegistrationDetails || null,
        surveyPlanNumber: v.surveyPlanNumber || null,
        notes: v.notes || null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(properties.id, propertyId),
          eq(properties.chamberId, ctx.chamber.id),
        ),
      )
      .returning();

    if (!row) return null;

    await tx.insert(auditLogs).values({
      chamberId: ctx.chamber.id,
      actorUserId: ctx.user.id,
      action: "PROPERTY_UPDATED",
      targetTable: "properties",
      targetId: propertyId,
      metadata: { title: row.title },
    });

    return row;
  });

  if (!updated) {
    return { ok: false, error: "Property not found." };
  }

  revalidatePath("/properties");
  revalidatePath(`/properties/${propertyId}`);
  revalidatePath(`/clients/${v.clientId}`);
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function archivePropertyAction(
  propertyId: string,
): Promise<PropertyActionResult> {
  const ctx = await requireChamberContext();
  assertPermission(ctx.role, "property:archive", ctx.chamber.rolePermissions);

  await withChamberContext(ctx.chamber.id, async (tx) => {
    await tx
      .update(properties)
      .set({ archivedAt: new Date(), updatedAt: new Date() })
      .where(
        and(eq(properties.id, propertyId), eq(properties.chamberId, ctx.chamber.id)),
      );

    await tx.insert(auditLogs).values({
      chamberId: ctx.chamber.id,
      actorUserId: ctx.user.id,
      action: "PROPERTY_ARCHIVED",
      targetTable: "properties",
      targetId: propertyId,
      metadata: {},
    });
  });

  revalidatePath("/properties");
  revalidatePath("/dashboard");
  return { ok: true };
}
