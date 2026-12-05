"use server";

import { and, eq, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { withChamberContext } from "@/db";
import {
  auditLogs,
  clients,
  properties,
  rentCycles,
  tenancies,
  tenants,
  units,
} from "@/db/schema";
import { getDefaultStatutoryNoticeRule } from "@/lib/dates";
import { assertPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import {
  parsePortfolioCsv,
  type CsvImportPreview,
  type ParsedImportRow,
} from "./parser";

export type ImportActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export interface CommitImportResult {
  clientsCreated: number;
  propertiesCreated: number;
  unitsCreated: number;
  tenanciesCreated: number;
  skippedUnits: string[];
}

const MAX_CSV_BYTES = 1_500_000; // 1.5 MB safeguard

export async function previewPortfolioCsvAction(
  csvText: string,
): Promise<ImportActionResult<CsvImportPreview>> {
  const ctx = await requireChamberContext();
  assertPermission(ctx.role, "property:write");
  assertPermission(ctx.role, "tenancy:write");

  if (!csvText.trim()) {
    return { ok: false, error: "Please upload or paste a non-empty CSV file." };
  }
  if (Buffer.byteLength(csvText, "utf8") > MAX_CSV_BYTES) {
    return { ok: false, error: "CSV file exceeds the 1.5 MB import limit." };
  }

  const preview = parsePortfolioCsv(csvText);
  return { ok: true, data: preview };
}

export async function commitPortfolioCsvAction(
  rows: ParsedImportRow[],
): Promise<ImportActionResult<CommitImportResult>> {
  const ctx = await requireChamberContext();
  assertPermission(ctx.role, "property:write");
  assertPermission(ctx.role, "tenancy:write");

  if (rows.length === 0) {
    return { ok: false, error: "No valid rows to import." };
  }
  if (rows.length > 500) {
    return {
      ok: false,
      error: "Import batches are limited to 500 rows per upload.",
    };
  }

  try {
    const result = await withChamberContext(ctx.chamber.id, async (tx) => {
      const existingClients = await tx
        .select()
        .from(clients)
        .where(
          and(eq(clients.chamberId, ctx.chamber.id), isNull(clients.archivedAt)),
        );
      const clientByName = new Map(
        existingClients.map((c) => [c.fullName.trim().toLowerCase(), c.id]),
      );

      const existingProperties = await tx
        .select()
        .from(properties)
        .where(
          and(
            eq(properties.chamberId, ctx.chamber.id),
            isNull(properties.archivedAt),
          ),
        );
      const propertyByKey = new Map(
        existingProperties.map((p) => [
          `${p.clientId}::${p.title.trim().toLowerCase()}`,
          p.id,
        ]),
      );

      let clientsCreated = 0;
      let propertiesCreated = 0;
      let unitsCreated = 0;
      let tenanciesCreated = 0;
      const skippedUnits: string[] = [];

      for (const row of rows) {
        const clientKey = row.clientName.trim().toLowerCase();
        let clientId = clientByName.get(clientKey);
        if (!clientId) {
          const [createdClient] = await tx
            .insert(clients)
            .values({
              chamberId: ctx.chamber.id,
              clientType: "INDIVIDUAL",
              fullName: row.clientName,
              phone: row.clientPhone,
              email: row.clientEmail,
            })
            .returning({ id: clients.id });
          clientId = createdClient.id;
          clientByName.set(clientKey, clientId);
          clientsCreated += 1;
        }

        const propKey = `${clientId}::${row.propertyTitle.trim().toLowerCase()}`;
        let propertyId = propertyByKey.get(propKey);
        if (!propertyId) {
          const [createdProp] = await tx
            .insert(properties)
            .values({
              chamberId: ctx.chamber.id,
              clientId,
              title: row.propertyTitle,
              addressLine: row.propertyAddress,
              city: row.propertyCity,
              state: row.propertyState,
              propertyType: row.propertyType,
            })
            .returning({ id: properties.id });
          propertyId = createdProp.id;
          propertyByKey.set(propKey, propertyId);
          propertiesCreated += 1;
        }

        const [existingUnit] = await tx
          .select({ id: units.id })
          .from(units)
          .where(
            and(
              eq(units.chamberId, ctx.chamber.id),
              eq(units.propertyId, propertyId),
              eq(units.unitLabel, row.unitLabel),
            ),
          )
          .limit(1);

        let unitId = existingUnit?.id;
        if (!unitId) {
          const unitCategory =
            row.propertyType === "COMMERCIAL_PLAZA"
              ? "COMMERCIAL"
              : row.propertyType === "WAREHOUSE"
                ? "INDUSTRIAL"
                : row.propertyType === "BARE_LAND"
                  ? "LAND"
                  : "RESIDENTIAL";
          const [createdUnit] = await tx
            .insert(units)
            .values({
              chamberId: ctx.chamber.id,
              propertyId,
              unitLabel: row.unitLabel,
              unitCategory,
              currency: row.tenancy?.currency ?? ctx.chamber.defaultCurrency,
              targetAnnualRentMinor: row.tenancy
                ? BigInt(row.tenancy.agreedRentMinor)
                : 0n,
            })
            .returning({ id: units.id });
          unitId = createdUnit.id;
          unitsCreated += 1;
        }

        if (row.tenancy) {
          const [occupied] = await tx
            .select({ id: tenancies.id })
            .from(tenancies)
            .where(
              and(
                eq(tenancies.chamberId, ctx.chamber.id),
                eq(tenancies.unitId, unitId),
                sql`${tenancies.status} IN ('ACTIVE', 'NOTICE_SERVED', 'IN_LITIGATION')`,
              ),
            )
            .limit(1);

          if (occupied) {
            skippedUnits.push(`${row.propertyTitle} — ${row.unitLabel}`);
            continue;
          }

          const [createdTenant] = await tx
            .insert(tenants)
            .values({
              chamberId: ctx.chamber.id,
              fullName: row.tenancy.tenantName,
              phone: row.tenancy.tenantPhone,
            })
            .returning({ id: tenants.id });

          const rule = getDefaultStatutoryNoticeRule(
            row.tenancy.tenancyType,
            row.propertyState,
          );
          const rentMinor = BigInt(row.tenancy.agreedRentMinor);

          const [createdTenancy] = await tx
            .insert(tenancies)
            .values({
              chamberId: ctx.chamber.id,
              unitId,
              tenantId: createdTenant.id,
              tenancyType: row.tenancy.tenancyType,
              jurisdictionState: row.propertyState,
              agreedRentMinor: rentMinor,
              currency: row.tenancy.currency,
              startDate: row.tenancy.cycleStart,
              currentCycleStart: row.tenancy.cycleStart,
              currentCycleEnd: row.tenancy.cycleEnd,
              requiresNoticeToQuit: rule.requiresNoticeToQuit,
              noticePeriodValue: rule.noticePeriodValue,
              noticePeriodUnit: rule.noticePeriodUnit,
              anniversaryRuleApplies: rule.anniversaryRuleApplies,
              status: "ACTIVE",
            })
            .returning({ id: tenancies.id });

          await tx.insert(rentCycles).values({
            chamberId: ctx.chamber.id,
            tenancyId: createdTenancy.id,
            cycleNumber: 1,
            periodStart: row.tenancy.cycleStart,
            periodEnd: row.tenancy.cycleEnd,
            rentDueMinor: rentMinor,
            currency: row.tenancy.currency,
            status: "OPEN",
          });

          tenanciesCreated += 1;
        }
      }

      await tx.insert(auditLogs).values({
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        action: "PORTFOLIO_CSV_IMPORTED",
        targetTable: "chambers",
        targetId: ctx.chamber.id,
        metadata: {
          rowsProcessed: rows.length,
          clientsCreated,
          propertiesCreated,
          unitsCreated,
          tenanciesCreated,
          skippedUnitsCount: skippedUnits.length,
        },
      });

      return {
        clientsCreated,
        propertiesCreated,
        unitsCreated,
        tenanciesCreated,
        skippedUnits,
      };
    });

    revalidatePath("/dashboard");
    revalidatePath("/clients");
    revalidatePath("/properties");
    revalidatePath("/tenancies");
    return { ok: true, data: result };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to commit CSV import.",
    };
  }
}
