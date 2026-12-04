import { and, asc, eq, isNull, sql } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { withChamberContext } from "@/db";
import { clients, properties, tenancies, units } from "@/db/schema";
import { serializeMinor } from "@/lib/money";
import { hasPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { UnitPanel, type UnitRowItem } from "@/modules/units/unit-panel";

export default async function PropertyDetailPage({
  params,
}: {
  params: Promise<{ propertyId: string }>;
}) {
  const { propertyId } = await params;
  const ctx = await requireChamberContext();
  const canWriteUnits = hasPermission(ctx.role, "unit:write");

  const data = await withChamberContext(ctx.chamber.id, async (tx) => {
    const [[prop], unitRows] = await Promise.all([
      tx
        .select({
          property: properties,
          clientName: clients.fullName,
          clientId: clients.id,
        })
        .from(properties)
        .innerJoin(
          clients,
          and(
            eq(clients.id, properties.clientId),
            eq(clients.chamberId, properties.chamberId),
          ),
        )
        .where(
          and(
            eq(properties.id, propertyId),
            eq(properties.chamberId, ctx.chamber.id),
            isNull(properties.archivedAt),
          ),
        )
        .limit(1),
      tx
        .select({
          id: units.id,
          unitLabel: units.unitLabel,
          unitCategory: units.unitCategory,
          currency: units.currency,
          targetAnnualRentMinor: units.targetAnnualRentMinor,
          availabilityOverride: units.availabilityOverride,
          liveTenancyCount: sql<number>`COUNT(${tenancies.id})::int`,
          activeTenancyId: sql<string | null>`MAX(${tenancies.id}::text)`,
        })
        .from(units)
        .leftJoin(
          tenancies,
          and(
            eq(tenancies.unitId, units.id),
            eq(tenancies.chamberId, units.chamberId),
            sql`${tenancies.status} IN ('ACTIVE', 'NOTICE_SERVED', 'IN_LITIGATION')`,
          ),
        )
        .where(
          and(
            eq(units.propertyId, propertyId),
            eq(units.chamberId, ctx.chamber.id),
            isNull(units.archivedAt),
          ),
        )
        .groupBy(units.id)
        .orderBy(asc(units.unitLabel)),
    ]);

    return { prop, unitRows };
  });

  if (!data.prop) {
    notFound();
  }

  const serializedUnits: UnitRowItem[] = data.unitRows.map((u) => ({
    id: u.id,
    unitLabel: u.unitLabel,
    unitCategory: u.unitCategory,
    currency: u.currency,
    targetAnnualRentMinor: serializeMinor(u.targetAnnualRentMinor),
    availabilityOverride: u.availabilityOverride as UnitRowItem["availabilityOverride"],
    isOccupied: u.liveTenancyCount > 0,
    activeTenancyId: u.activeTenancyId,
  }));

  const p = data.prop.property;

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border-hairline)] pb-4">
        <Link
          href="/properties"
          className="text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
        >
          Properties
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-2.5">
          <h1 className="font-display text-2xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)] sm:text-[26px]">
            {p.title}
          </h1>
          <Badge tone="neutral">{p.propertyType.replaceAll("_", " ")}</Badge>
        </div>
        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
          {p.addressLine}, {p.city}, {p.state}
          {p.lga ? ` (${p.lga} LGA)` : ""} — Owned by{" "}
          <Link
            href={`/clients/${data.prop.clientId}`}
            className="font-medium text-[var(--accent-chambers)] hover:underline"
          >
            {data.prop.clientName}
          </Link>
        </p>
      </div>

      {/* Title Metadata */}
      <section className="grid grid-cols-1 gap-px overflow-hidden rounded-md border border-[var(--border-hairline)] bg-[var(--border-hairline)] sm:grid-cols-3">
        <div className="bg-[var(--surface-ledger)] p-4">
          <p className="text-xs text-[var(--ink-secondary)]">Title instrument</p>
          <p className="mt-1 text-sm font-medium text-[var(--ink-primary)]">
            {p.titleDocumentType || "Not recorded"}
          </p>
        </div>
        <div className="bg-[var(--surface-ledger)] p-4">
          <p className="text-xs text-[var(--ink-secondary)]">Registration details</p>
          <p className="mt-1 text-sm font-medium text-[var(--ink-primary)]">
            {p.titleRegistrationDetails || "Not recorded"}
          </p>
        </div>
        <div className="bg-[var(--surface-ledger)] p-4">
          <p className="text-xs text-[var(--ink-secondary)]">Survey plan</p>
          <p className="mt-1 text-sm font-medium tabular-nums text-[var(--ink-primary)]">
            {p.surveyPlanNumber || "Not recorded"}
          </p>
        </div>
      </section>

      <UnitPanel
        propertyId={p.id}
        defaultCurrency={ctx.chamber.defaultCurrency}
        canWrite={canWriteUnits}
        units={serializedUnits}
      />
    </div>
  );
}
