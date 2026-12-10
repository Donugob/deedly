import { Buildings, Plus } from "@phosphor-icons/react/dist/ssr";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { ActionLink } from "@/components/layout/nav-feedback";
import { EmptyState } from "@/components/ui/empty-state";
import { PageReveal } from "@/components/ui/motion";
import { withChamberContext } from "@/db";
import { clients, properties, tenancies, units } from "@/db/schema";
import { hasPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { PropertiesRegister } from "@/modules/properties/properties-register";

export default async function PropertiesPage() {
  const ctx = await requireChamberContext();
  const canWrite = hasPermission(ctx.role, "property:write", ctx.chamber.rolePermissions);

  const rows = await withChamberContext(ctx.chamber.id, async (tx) => {
    return tx
      .select({
        id: properties.id,
        title: properties.title,
        propertyType: properties.propertyType,
        addressLine: properties.addressLine,
        city: properties.city,
        state: properties.state,
        lga: properties.lga,
        titleDocumentType: properties.titleDocumentType,
        clientName: clients.fullName,
        clientId: clients.id,
        unitCount: sql<number>`COUNT(DISTINCT ${units.id})::int`,
        occupiedCount: sql<number>`COUNT(DISTINCT ${tenancies.unitId})::int`,
      })
      .from(properties)
      .innerJoin(
        clients,
        and(
          eq(clients.id, properties.clientId),
          eq(clients.chamberId, properties.chamberId),
        ),
      )
      .leftJoin(
        units,
        and(
          eq(units.propertyId, properties.id),
          eq(units.chamberId, properties.chamberId),
          isNull(units.archivedAt),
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
          eq(properties.chamberId, ctx.chamber.id),
          isNull(properties.archivedAt),
        ),
      )
      .groupBy(properties.id, clients.id)
      .orderBy(desc(properties.createdAt))
      .limit(250);
  });

  return (
    <PageReveal className="space-y-6">
      <div className="flex flex-col justify-between gap-3 border-b border-[var(--border-hairline)] pb-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)] sm:text-[26px]">
            Properties
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Managed real estate assets, title metadata, and rentable units.
          </p>
        </div>
        {canWrite ? (
          <ActionLink href="/properties/new" variant="primary" size="md">
            <Plus size={15} weight="bold" />
            Add property
          </ActionLink>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<Buildings size={22} weight="regular" />}
          title="No properties registered yet"
          description="Register a landlord's building, plaza, duplex, or land parcel to define rentable units and track tenants."
          actionLabel={canWrite ? "Add property" : undefined}
          actionHref={canWrite ? "/properties/new" : undefined}
        />
      ) : (
        <PropertiesRegister rows={rows} />
      )}
    </PageReveal>
  );
}
