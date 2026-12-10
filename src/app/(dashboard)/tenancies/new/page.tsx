import { ArrowLeft, Buildings, Key, UsersThree } from "@phosphor-icons/react/dist/ssr";
import { and, asc, count, eq, isNull, sql } from "drizzle-orm";
import Link from "next/link";
import { AccessDenied } from "@/components/ui/access-denied";
import { EmptyState } from "@/components/ui/empty-state";
import { PageReveal } from "@/components/ui/motion";
import { withChamberContext } from "@/db";
import { clients, properties, tenancies, units } from "@/db/schema";
import { hasPermission } from "@/lib/rbac";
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
  if (!hasPermission(ctx.role, "tenancy:write", ctx.chamber.rolePermissions)) {
    return (
      <AccessDenied
        role={ctx.role}
        section="Assigning tenants"
        backHref="/tenancies"
        backLabel="Back to tenants"
      />
    );
  }

  const { vacantUnits, clientCount, propertyCount } = await withChamberContext(
    ctx.chamber.id,
    async (tx) => {
      const [rows, [cCount], [pCount]] = await Promise.all([
        tx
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
          .orderBy(asc(properties.title), asc(units.unitLabel)),
        tx
          .select({ total: count() })
          .from(clients)
          .where(
            and(eq(clients.chamberId, ctx.chamber.id), isNull(clients.archivedAt)),
          ),
        tx
          .select({ total: count() })
          .from(properties)
          .where(
            and(
              eq(properties.chamberId, ctx.chamber.id),
              isNull(properties.archivedAt),
            ),
          ),
      ]);

      return {
        vacantUnits: rows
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
          })),
        clientCount: cCount?.total ?? 0,
        propertyCount: pCount?.total ?? 0,
      };
    },
  );

  if (vacantUnits.length === 0) {
    if (clientCount === 0) {
      return (
        <PageReveal className="mx-auto max-w-2xl">
          <EmptyState
            icon={<UsersThree size={22} weight="regular" />}
            title="Start by adding a landlord client"
            description="Before assigning a tenant, register the landlord client, then add their property and rentable unit."
            actionLabel="Add first client"
            actionHref="/clients/new"
          />
        </PageReveal>
      );
    }

    if (propertyCount === 0) {
      return (
        <PageReveal className="mx-auto max-w-2xl">
          <EmptyState
            icon={<Buildings size={22} weight="regular" />}
            title="Register a property first"
            description="Every lease is bound to a specific rentable unit. Register a property next to create units for your tenants."
            actionLabel="Add property"
            actionHref="/properties/new"
          />
        </PageReveal>
      );
    }

    return (
      <PageReveal className="mx-auto max-w-2xl">
        <EmptyState
          icon={<Key size={22} weight="regular" />}
          title="No vacant units available"
          description="All current units are occupied — or your multi-unit property still needs flats/shops added. Open a property to add a new unit."
          actionLabel="View properties"
          actionHref="/properties"
        />
      </PageReveal>
    );
  }

  return (
    <PageReveal className="mx-auto max-w-3xl space-y-6">
      <div className="border-b border-[var(--border-hairline)] pb-4">
        <Link
          href="/tenancies"
          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
        >
          <ArrowLeft size={12} weight="bold" />
          <span>Tenancies</span>
        </Link>
        <h1 className="mt-1.5 font-display text-2xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)] sm:text-[26px]">
          Assign tenant
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
          Bind a tenant to a vacant unit, initialize billing Cycle #1, and set
          statutory notice parameters in three quick steps.
        </p>
      </div>

      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-6 shadow-[var(--shadow-card)]">
        <AssignTenancyForm vacantUnits={vacantUnits} defaultUnitId={unitId} />
      </div>
    </PageReveal>
  );
}
