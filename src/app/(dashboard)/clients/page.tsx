import { Plus, UsersThree } from "@phosphor-icons/react/dist/ssr";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageReveal } from "@/components/ui/motion";
import { withChamberContext } from "@/db";
import { clients, properties } from "@/db/schema";
import { formatBpsAsPercent } from "@/lib/money";
import { hasPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";

const CLIENT_TYPE_LABELS: Record<string, string> = {
  INDIVIDUAL: "Individual",
  CORPORATE: "Corporate",
  ESTATE_TRUST: "Estate / Trust",
};

export default async function ClientsPage() {
  const ctx = await requireChamberContext();
  const canWrite = hasPermission(ctx.role, "client:write");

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
      .where(and(eq(clients.chamberId, ctx.chamber.id), isNull(clients.archivedAt)))
      .groupBy(clients.id)
      .orderBy(desc(clients.createdAt));
  });

  return (
    <PageReveal className="space-y-6">
      <div className="flex flex-col justify-between gap-3 border-b border-[var(--border-hairline)] pb-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)] sm:text-[26px]">
            Clients (landlords)
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Retained landlords, estates, and corporate property owners.
          </p>
        </div>
        {canWrite ? (
          <Link
            href="/clients/new"
            className="inline-flex h-9.5 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-chambers)] px-4 text-sm font-medium text-white shadow-[0_1px_2px_rgba(14,27,23,0.18)] transition-all hover:bg-[var(--accent-chambers-hover)] active:scale-[0.985]"
          >
            <Plus size={15} weight="bold" />
            Add client
          </Link>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<UsersThree size={22} weight="regular" />}
          title="No clients registered yet"
          description="Add your first landlord or estate client to begin tracking properties, rentable units, and fiduciary remittances."
          actionLabel={canWrite ? "Add client" : undefined}
          actionHref={canWrite ? "/clients/new" : undefined}
        />
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {rows.map((client) => {
              const effectiveBps =
                client.customCommissionBps ?? ctx.chamber.defaultCommissionBps;
              return (
                <Link
                  key={client.id}
                  href={`/clients/${client.id}`}
                  className="block rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-4 shadow-[var(--shadow-card)] transition-colors hover:border-[var(--border-strong)]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--accent-chambers)]">
                        {client.fullName}
                      </p>
                      <p className="mt-0.5 text-xs tabular-nums text-[var(--ink-secondary)]">
                        {client.phone}
                        {client.email ? ` · ${client.email}` : ""}
                      </p>
                    </div>
                    <Badge tone="neutral">
                      {CLIENT_TYPE_LABELS[client.clientType] ?? client.clientType}
                    </Badge>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-[var(--border-hairline)] pt-2.5 text-xs text-[var(--ink-secondary)]">
                    <span className="tabular-nums">
                      <strong className="font-semibold text-[var(--ink-primary)]">
                        {client.propertyCount}
                      </strong>{" "}
                      propert{client.propertyCount === 1 ? "y" : "ies"}
                    </span>
                    <span className="tabular-nums">
                      Fee: {formatBpsAsPercent(effectiveBps)}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>

          {/* Desktop Ledger Table */}
          <div className="hidden overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] shadow-[var(--shadow-card)] md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-xs font-medium text-[var(--ink-secondary)]">
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3 text-right">Properties</th>
                  <th className="px-4 py-3 text-right">Fee rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {rows.map((client) => {
                  const effectiveBps =
                    client.customCommissionBps ?? ctx.chamber.defaultCommissionBps;
                  return (
                    <tr
                      key={client.id}
                      className="transition-colors hover:bg-[var(--surface-canvas)]/70"
                    >
                      <td className="px-4 py-3.5 font-medium">
                        <Link
                          href={`/clients/${client.id}`}
                          className="text-[var(--accent-chambers)] hover:underline"
                        >
                          {client.fullName}
                        </Link>
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge tone="neutral">
                          {CLIENT_TYPE_LABELS[client.clientType] ?? client.clientType}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[var(--ink-secondary)]">
                        <div className="tabular-nums">{client.phone}</div>
                        {client.email ? <div>{client.email}</div> : null}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums font-medium text-[var(--ink-primary)]">
                        {client.propertyCount}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-[var(--ink-secondary)]">
                        {formatBpsAsPercent(effectiveBps)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </PageReveal>
  );
}
