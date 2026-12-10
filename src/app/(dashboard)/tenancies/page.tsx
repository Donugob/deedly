import { Key, Plus } from "@phosphor-icons/react/dist/ssr";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { ActionLink } from "@/components/layout/nav-feedback";
import { EmptyState } from "@/components/ui/empty-state";
import { PageReveal } from "@/components/ui/motion";
import { withChamberContext } from "@/db";
import { clients, properties, tenancies, tenants, units } from "@/db/schema";
import { serializeMinor } from "@/lib/money";
import { hasPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { TenanciesRegister } from "@/modules/tenancies/tenancies-register";

export default async function TenanciesPage() {
  const ctx = await requireChamberContext();
  const canWrite = hasPermission(ctx.role, "tenancy:write", ctx.chamber.rolePermissions);

  const rows = await withChamberContext(ctx.chamber.id, async (tx) => {
    const [tenancyRows, urgencyRows] = await Promise.all([
      tx
        .select({
          id: tenancies.id,
          tenancyType: tenancies.tenancyType,
          currency: tenancies.currency,
          agreedRentMinor: tenancies.agreedRentMinor,
          currentCycleStart: tenancies.currentCycleStart,
          currentCycleEnd: tenancies.currentCycleEnd,
          status: tenancies.status,
          tenantName: tenants.fullName,
          tenantPhone: tenants.phone,
          unitLabel: units.unitLabel,
          propertyTitle: properties.title,
          clientName: clients.fullName,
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
        .innerJoin(
          clients,
          and(
            eq(clients.id, properties.clientId),
            eq(clients.chamberId, properties.chamberId),
          ),
        )
        .where(
          and(
            eq(tenancies.chamberId, ctx.chamber.id),
            isNull(properties.archivedAt),
          ),
        )
        .orderBy(asc(tenancies.currentCycleEnd))
        .limit(250),
      tx.execute<{
        tenancy_id: string;
        urgency_bucket: string;
        days_until_expiry: number;
      }>(sql`
        SELECT tenancy_id, urgency_bucket, days_until_expiry
        FROM v_tenancy_urgency
        WHERE chamber_id = ${ctx.chamber.id}::uuid
      `),
    ]);

    const urgencyMap = new Map(urgencyRows.map((u) => [u.tenancy_id, u]));
    return tenancyRows.map((t) => {
      const urg = urgencyMap.get(t.id);
      return {
        id: t.id,
        tenancyType: t.tenancyType,
        currency: t.currency,
        agreedRentMinor: serializeMinor(t.agreedRentMinor),
        currentCycleStart: t.currentCycleStart,
        currentCycleEnd: t.currentCycleEnd,
        status: t.status,
        tenantName: t.tenantName,
        tenantPhone: t.tenantPhone,
        unitLabel: t.unitLabel,
        propertyTitle: t.propertyTitle,
        clientName: t.clientName,
        urgencyBucket: urg?.urgency_bucket ?? null,
        daysUntilExpiry: urg?.days_until_expiry ?? null,
      };
    });
  });

  return (
    <PageReveal className="space-y-6">
      <div className="flex flex-col justify-between gap-3 border-b border-[var(--border-hairline)] pb-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)] sm:text-[26px]">
            Tenants
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Active leases, expiration horizons, and rent payment status.
          </p>
        </div>
        {canWrite ? (
          <ActionLink href="/tenancies/new" variant="primary" size="md">
            <Plus size={15} weight="bold" />
            Assign tenant
          </ActionLink>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<Key size={22} weight="regular" />}
          title="No tenants assigned yet"
          description="Assign a tenant to a vacant unit to start tracking rent cycles, statutory notice windows, and serialized receipts."
          actionLabel={canWrite ? "Assign tenant" : undefined}
          actionHref={canWrite ? "/tenancies/new" : undefined}
        />
      ) : (
        <TenanciesRegister rows={rows} />
      )}
    </PageReveal>
  );
}
