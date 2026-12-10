import { and, asc, eq, ilike, inArray, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import { withChamberContext } from "@/db";
import { properties, tenancies, tenants, units } from "@/db/schema";
import { formatDisplayDate } from "@/lib/dates";
import { formatTenancyStatus } from "@/lib/labels";
import { formatMinorUnits } from "@/lib/money";
import { getChamberContext } from "@/lib/session";

export interface QuickPickerTenancy {
  id: string;
  tenantName: string;
  unitLabel: string;
  propertyTitle: string;
  currentCycleEnd: string;
  statusLabel: string;
  agreedRentFormatted: string;
}

export async function GET(request: Request) {
  const ctx = await getChamberContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const rawQuery = (searchParams.get("q") ?? "").trim().slice(0, 100);

  const rows = await withChamberContext(ctx.chamber.id, async (tx) => {
    const conditions = [
      eq(tenancies.chamberId, ctx.chamber.id),
      inArray(tenancies.status, ["ACTIVE", "NOTICE_SERVED", "IN_LITIGATION"]),
    ];

    if (rawQuery.length >= 1) {
      const pattern = `%${rawQuery.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_")}%`;
      const searchCond = or(
        ilike(tenants.fullName, pattern),
        ilike(tenants.phone, pattern),
        ilike(units.unitLabel, pattern),
        ilike(properties.title, pattern),
      );
      if (searchCond) conditions.push(searchCond);
    }

    return tx
      .select({
        id: tenancies.id,
        status: tenancies.status,
        currentCycleEnd: tenancies.currentCycleEnd,
        agreedRentMinor: tenancies.agreedRentMinor,
        currency: tenancies.currency,
        tenantName: tenants.fullName,
        unitLabel: units.unitLabel,
        propertyTitle: properties.title,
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
      .where(and(...conditions))
      .orderBy(asc(tenancies.currentCycleEnd))
      .limit(15);
  });

  const result: QuickPickerTenancy[] = rows.map((r) => ({
    id: r.id,
    tenantName: r.tenantName,
    unitLabel: r.unitLabel,
    propertyTitle: r.propertyTitle,
    currentCycleEnd: formatDisplayDate(r.currentCycleEnd),
    statusLabel: formatTenancyStatus(r.status),
    agreedRentFormatted: formatMinorUnits(r.agreedRentMinor, r.currency),
  }));

  return NextResponse.json({ tenancies: result });
}
