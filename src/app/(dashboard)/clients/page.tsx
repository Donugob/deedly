import { Plus, UsersThree } from "@phosphor-icons/react/dist/ssr";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { ActionLink } from "@/components/layout/nav-feedback";
import { EmptyState } from "@/components/ui/empty-state";
import { PageReveal } from "@/components/ui/motion";
import { withChamberContext } from "@/db";
import { clients, properties } from "@/db/schema";
import { hasPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { ClientsRegister } from "@/modules/clients/clients-register";

export default async function ClientsPage() {
  const ctx = await requireChamberContext();
  const canWrite = hasPermission(ctx.role, "client:write", ctx.chamber.rolePermissions);

  const rows = await withChamberContext(ctx.chamber.id, async (tx) => {
    return tx
      .select({
        id: clients.id,
        fullName: clients.fullName,
        clientType: clients.clientType,
        phone: clients.phone,
        email: clients.email,
        preferredCurrency: clients.preferredCurrency,
        customCommissionBps: clients.customCommissionBps,
        propertyCount: sql<number>`COUNT(${properties.id})::int`,
      })
      .from(clients)
      .leftJoin(
        properties,
        and(
          eq(properties.clientId, clients.id),
          eq(properties.chamberId, clients.chamberId),
          isNull(properties.archivedAt),
        ),
      )
      .where(
        and(eq(clients.chamberId, ctx.chamber.id), isNull(clients.archivedAt)),
      )
      .groupBy(clients.id)
      .orderBy(desc(clients.createdAt))
      .limit(250);
  });

  return (
    <PageReveal className="space-y-6">
      <div className="flex flex-col justify-between gap-3 border-b border-[var(--border-hairline)] pb-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)] sm:text-[26px]">
            Landlords
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Retained property owners, estates, and corporate landlords.
          </p>
        </div>
        {canWrite ? (
          <ActionLink href="/clients/new" variant="primary" size="md">
            <Plus size={15} weight="bold" />
            Add landlord
          </ActionLink>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<UsersThree size={22} weight="regular" />}
          title="No landlords registered yet"
          description="Add your first landlord or estate client to begin tracking properties, rentable units, and payouts."
          actionLabel={canWrite ? "Add landlord" : undefined}
          actionHref={canWrite ? "/clients/new" : undefined}
        />
      ) : (
        <ClientsRegister
          rows={rows.map((c) => ({
            id: c.id,
            fullName: c.fullName,
            clientType: c.clientType,
            phone: c.phone,
            email: c.email,
            preferredCurrency: c.preferredCurrency,
            effectiveCommissionBps:
              c.customCommissionBps ?? ctx.chamber.defaultCommissionBps,
            propertyCount: c.propertyCount,
          }))}
        />
      )}
    </PageReveal>
  );
}
