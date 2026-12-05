import {
  ArrowLeft,
  ArrowRight,
  Sparkle,
} from "@phosphor-icons/react/dist/ssr";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionLink } from "@/components/layout/nav-feedback";
import { Badge } from "@/components/ui/badge";
import { PageReveal } from "@/components/ui/motion";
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
  const canAssignTenancy = hasPermission(ctx.role, "tenancy:write");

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
    availabilityOverride:
      u.availabilityOverride as UnitRowItem["availabilityOverride"],
    isOccupied: u.liveTenancyCount > 0,
    activeTenancyId: u.activeTenancyId,
  }));

  const p = data.prop.property;
  const firstVacantUnit = serializedUnits.find((u) => !u.isOccupied);
  const occupiedCount = serializedUnits.filter((u) => u.isOccupied).length;

  return (
    <PageReveal className="space-y-6">
      <div className="border-b border-[var(--border-hairline)] pb-5">
        <Link
          href="/properties"
          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
        >
          <ArrowLeft size={12} weight="bold" />
          <span>Properties</span>
        </Link>
        <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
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
            className="font-semibold text-[var(--accent-chambers)] hover:underline"
          >
            {data.prop.clientName}
          </Link>
        </p>
      </div>

      {/* Contextual Next-Step Guidance for Fresh Properties */}
      {serializedUnits.length === 0 && canWriteUnits ? (
        <div className="flex items-start gap-3 rounded-xl border border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)] px-4 py-3.5 text-xs text-[var(--ink-primary)]">
          <Sparkle
            size={16}
            weight="fill"
            className="mt-0.5 shrink-0 text-[var(--accent-brass)]"
          />
          <div>
            <p className="font-semibold">
              Next step: Define rentable units for {p.title}
            </p>
            <p className="mt-0.5 text-[var(--ink-secondary)]">
              Add each flat, shop, or office below (for example, Flat 1A, Flat
              1B) so you can assign tenants and track rent cycles individually.
            </p>
          </div>
        </div>
      ) : occupiedCount === 0 && firstVacantUnit && canAssignTenancy ? (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)] px-4 py-3.5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3 text-xs text-[var(--ink-primary)]">
            <Sparkle
              size={16}
              weight="fill"
              className="mt-0.5 shrink-0 text-[var(--accent-brass)]"
            />
            <div>
              <p className="font-semibold">
                {firstVacantUnit.unitLabel} is vacant and ready for occupancy
              </p>
              <p className="mt-0.5 text-[var(--ink-secondary)]">
                Next step: Assign a tenant to initialize billing Cycle #1 and
                statutory notice dates.
              </p>
            </div>
          </div>
          <ActionLink
            href={`/tenancies/new?unitId=${firstVacantUnit.id}`}
            size="sm"
            className="shrink-0 self-start sm:self-center"
          >
            <span>Assign tenant</span>
            <ArrowRight size={13} weight="bold" />
          </ActionLink>
        </div>
      ) : null}

      {/* Title Metadata */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-4 shadow-[var(--shadow-card)]">
          <p className="text-xs text-[var(--ink-secondary)]">Title instrument</p>
          <p className="mt-1 text-sm font-medium text-[var(--ink-primary)]">
            {p.titleDocumentType || "Not recorded"}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-4 shadow-[var(--shadow-card)]">
          <p className="text-xs text-[var(--ink-secondary)]">
            Registration details
          </p>
          <p className="mt-1 text-sm font-medium text-[var(--ink-primary)]">
            {p.titleRegistrationDetails || "Not recorded"}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-4 shadow-[var(--shadow-card)]">
          <p className="text-xs text-[var(--ink-secondary)]">Survey plan</p>
          <p className="mt-1 font-mono text-sm font-medium tabular-nums text-[var(--ink-primary)]">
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
    </PageReveal>
  );
}
