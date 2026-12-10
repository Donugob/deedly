import { and, eq, ilike, isNull, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import { withChamberContext } from "@/db";
import { clients, properties, tenancies, tenants, units } from "@/db/schema";
import { getChamberContext } from "@/lib/session";

export interface GlobalSearchResultItem {
  id: string;
  type: "CLIENT" | "PROPERTY" | "TENANCY";
  title: string;
  subtitle: string;
  href: string;
}

export async function GET(request: Request) {
  const ctx = await getChamberContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const rawQuery = (searchParams.get("q") ?? "").trim().slice(0, 100);

  if (rawQuery.length < 2) {
    return NextResponse.json({ results: [] satisfies GlobalSearchResultItem[] });
  }

  const pattern = `%${rawQuery.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_")}%`;

  const results = await withChamberContext(ctx.chamber.id, async (tx) => {
    const [clientHits, propertyHits, tenancyHits] = await Promise.all([
      tx
        .select({
          id: clients.id,
          fullName: clients.fullName,
          phone: clients.phone,
          email: clients.email,
        })
        .from(clients)
        .where(
          and(
            eq(clients.chamberId, ctx.chamber.id),
            isNull(clients.archivedAt),
            or(
              ilike(clients.fullName, pattern),
              ilike(clients.phone, pattern),
              ilike(clients.email, pattern),
            ),
          ),
        )
        .limit(5),
      tx
        .select({
          id: properties.id,
          title: properties.title,
          addressLine: properties.addressLine,
          city: properties.city,
          state: properties.state,
        })
        .from(properties)
        .where(
          and(
            eq(properties.chamberId, ctx.chamber.id),
            isNull(properties.archivedAt),
            or(
              ilike(properties.title, pattern),
              ilike(properties.addressLine, pattern),
              ilike(properties.city, pattern),
            ),
          ),
        )
        .limit(5),
      tx
        .select({
          tenancyId: tenancies.id,
          status: tenancies.status,
          tenantName: tenants.fullName,
          tenantPhone: tenants.phone,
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
        .where(
          and(
            eq(tenancies.chamberId, ctx.chamber.id),
            or(
              ilike(tenants.fullName, pattern),
              ilike(tenants.phone, pattern),
              ilike(units.unitLabel, pattern),
              ilike(properties.title, pattern),
            ),
          ),
        )
        .limit(8),
    ]);

    const items: GlobalSearchResultItem[] = [
      ...tenancyHits.map((t) => ({
        id: t.tenancyId,
        type: "TENANCY" as const,
        title: t.tenantName,
        subtitle: `${t.unitLabel}, ${t.propertyTitle} · ${t.status.replaceAll("_", " ")}`,
        href: `/tenancies/${t.tenancyId}`,
      })),
      ...propertyHits.map((p) => ({
        id: p.id,
        type: "PROPERTY" as const,
        title: p.title,
        subtitle: `${p.addressLine}, ${p.city} (${p.state})`,
        href: `/properties/${p.id}`,
      })),
      ...clientHits.map((c) => ({
        id: c.id,
        type: "CLIENT" as const,
        title: c.fullName,
        subtitle: c.phone || c.email || "Landlord client",
        href: `/clients/${c.id}`,
      })),
    ];

    return items;
  });

  return NextResponse.json({ results });
}
