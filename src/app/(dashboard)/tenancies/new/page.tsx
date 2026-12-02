import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { EmptyState } from "@/components/ui/empty-state";
import { withChamberContext } from "@/db";
import { properties, tenancies, units } from "@/db/schema";
import { assertPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import {
  AssignTenancyForm,
  type VacantUnitOption,
} from "@/modules/tenancies/assign-tenancy-form";

export default async function NewTenancyPage({
  searchParams,
}: {
  searchParams: Promise<{ unitId?: string }>;
}) {
  const { unitId } = await searchParams;
  const ctx = await requireChamberContext();
  assertPermission(ctx.role, "tenancy:write");

  const vacantUnits = await withChamberContext(ctx.chamber.id, async (tx) => {
    const rows = await tx
      .select({
        id: units.id,
        unitLabel: units.unitLabel,
        currency: units.currency,
        targetAnnualRentMinor: units.targetAnnualRentMinor,
        propertyTitle: properties.title,
        propertyState: properties.state,
        liveTenancyCount: sql<number>`COUNT(${tenancies.id})::int`,
      })
      .from(units)
      .innerJoin(
        properties,
        and(
          eq(properties.id, units.propertyId),
          eq(properties.chamberId, units.chamberId),
        ),
      )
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
          eq(units.chamberId, ctx.chamber.id),
          isNull(units.archivedAt),
          isNull(properties.archivedAt),
        ),
      )
      .groupBy(units.id, properties.id)
      .orderBy(asc(properties.title), asc(units.unitLabel));

    return rows
      .filter((r) => r.liveTenancyCount === 0)
      .map<VacantUnitOption>((r) => ({
        id: r.id,
        unitLabel: r.unitLabel,
        propertyTitle: r.propertyTitle,
        propertyState: r.propertyState,
        currency: r.currency,
        targetAnnualRentMajor:
          r.targetAnnualRentMinor > 0n
            ? (Number(r.targetAnnualRentMinor) / 100).toString()
            : "",
      }));
  });

  if (vacantUnits.length === 0) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          title="No vacant units available"
          description="Add a property or rentable unit first before assigning a new tenant."
          actionLabel="View properties"
          actionHref="/properties"
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="border-b border-[var(--border-hairline)] pb-4">
        <h1 className="text-xl font-semibold tracking-tight text-[var(--ink-primary)]">
          Assign tenant
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
          Bind a tenant to a vacant unit, initialize billing cycle #1, and set
          statutory notice parameters.
        </p>
      </div>

      <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-6">
        <AssignTenancyForm vacantUnits={vacantUnits} defaultUnitId={unitId} />
      </div>
    </div>
  );
}
