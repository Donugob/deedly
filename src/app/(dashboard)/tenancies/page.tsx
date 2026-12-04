import { Key, Plus } from "@phosphor-icons/react/dist/ssr";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageReveal } from "@/components/ui/motion";
import { withChamberContext } from "@/db";
import { clients, properties, tenancies, tenants, units } from "@/db/schema";
import { formatMinorUnits } from "@/lib/money";
import { hasPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";

const URGENCY_BADGE: Record<
  string,
  {
    label: string;
    tone: "overdue" | "immediate" | "watch" | "horizon" | "active" | "neutral";
  }
> = {
  OVERDUE: { label: "Overdue", tone: "overdue" },
  DUE_1_30: { label: "1–30 days", tone: "immediate" },
  DUE_31_90: { label: "31–90 days", tone: "watch" },
  NOTICE_HORIZON_3_6M: { label: "3–6m notice", tone: "horizon" },
  ACTIVE_6M_PLUS: { label: "Active", tone: "active" },
};

export default async function TenanciesPage() {
  const ctx = await requireChamberContext();
  const canWrite = hasPermission(ctx.role, "tenancy:write");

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
        .orderBy(asc(tenancies.currentCycleEnd)),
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
    return tenancyRows.map((t) => ({
      ...t,
      urgency: urgencyMap.get(t.id) ?? null,
    }));
  });

  return (
    <PageReveal className="space-y-6">
      <div className="flex flex-col justify-between gap-3 border-b border-[var(--border-hairline)] pb-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)] sm:text-[26px]">
            Tenancies
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Active leases, expiration horizons, and rent cycle status.
          </p>
        </div>
        {canWrite ? (
          <Link
            href="/tenancies/new"
            className="inline-flex h-9.5 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-chambers)] px-4 text-sm font-medium text-white shadow-[0_1px_2px_rgba(14,27,23,0.18)] transition-all hover:bg-[var(--accent-chambers-hover)] active:scale-[0.985]"
          >
            <Plus size={15} weight="bold" />
            Assign tenant
          </Link>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<Key size={22} weight="regular" />}
          title="No tenancies assigned yet"
          description="Assign a tenant to a vacant unit to start tracking rent cycles, statutory notice windows, and serialized receipts."
          actionLabel={canWrite ? "Assign tenant" : undefined}
          actionHref={canWrite ? "/tenancies/new" : undefined}
        />
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {rows.map((row) => {
              const badgeInfo = row.urgency
                ? URGENCY_BADGE[row.urgency.urgency_bucket] ?? {
                    label: row.status,
                    tone: "neutral" as const,
                  }
                : { label: row.status, tone: "neutral" as const };
              return (
                <Link
                  key={row.id}
                  href={`/tenancies/${row.id}`}
                  className="block rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-4 shadow-[var(--shadow-card)] transition-colors hover:border-[var(--border-strong)]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[var(--accent-chambers)]">
                        {row.tenantName}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                        {row.unitLabel}, {row.propertyTitle}
                      </p>
                    </div>
                    <Badge tone={badgeInfo.tone} dot>
                      {badgeInfo.label}
                    </Badge>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-[var(--border-hairline)] pt-2.5 text-xs tabular-nums">
                    <span className="font-semibold text-[var(--ink-primary)]">
                      {formatMinorUnits(row.agreedRentMinor, row.currency)}
                    </span>
                    <span className="text-[var(--ink-secondary)]">
                      Ends {row.currentCycleEnd}
                      {row.urgency
                        ? ` · ${
                            row.urgency.days_until_expiry < 0
                              ? `${Math.abs(row.urgency.days_until_expiry)}d overdue`
                              : `${row.urgency.days_until_expiry}d left`
                          }`
                        : ""}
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
                  <th className="px-4 py-3">Tenant &amp; premises</th>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3 text-right">Agreed rent</th>
                  <th className="px-4 py-3">Cycle expiry</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {rows.map((row) => {
                  const badgeInfo = row.urgency
                    ? URGENCY_BADGE[row.urgency.urgency_bucket] ?? {
                        label: row.status,
                        tone: "neutral" as const,
                      }
                    : { label: row.status, tone: "neutral" as const };
                  return (
                    <tr
                      key={row.id}
                      className="transition-colors hover:bg-[var(--surface-canvas)]/70"
                    >
                      <td className="px-4 py-3.5">
                        <Link
                          href={`/tenancies/${row.id}`}
                          className="font-medium text-[var(--accent-chambers)] hover:underline"
                        >
                          {row.tenantName}
                        </Link>
                        <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                          {row.unitLabel}, {row.propertyTitle}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[var(--ink-secondary)]">
                        {row.clientName}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums font-semibold text-[var(--ink-primary)]">
                        {formatMinorUnits(row.agreedRentMinor, row.currency)}
                      </td>
                      <td className="px-4 py-3.5 tabular-nums text-xs text-[var(--ink-primary)]">
                        <div>{row.currentCycleEnd}</div>
                        {row.urgency ? (
                          <div className="text-[var(--ink-muted)]">
                            {row.urgency.days_until_expiry < 0
                              ? `${Math.abs(row.urgency.days_until_expiry)}d overdue`
                              : `${row.urgency.days_until_expiry}d left`}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge tone={badgeInfo.tone} dot>
                          {badgeInfo.label}
                        </Badge>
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
