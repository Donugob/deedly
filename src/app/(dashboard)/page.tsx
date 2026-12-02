import { and, count, eq, isNull, sql } from "drizzle-orm";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { withChamberContext } from "@/db";
import { clients, properties, tenancies, units } from "@/db/schema";
import { formatMinorUnits } from "@/lib/money";
import { hasPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";

export default async function DashboardHomePage() {
  const ctx = await requireChamberContext();

  const summary = await withChamberContext(ctx.chamber.id, async (tx) => {
    const [
      [clientCount],
      [propertyCount],
      [unitCount],
      [occupiedCount],
      urgencyRows,
      trustRows,
    ] = await Promise.all([
      tx
        .select({ total: count() })
        .from(clients)
        .where(and(eq(clients.chamberId, ctx.chamber.id), isNull(clients.archivedAt))),
      tx
        .select({ total: count() })
        .from(properties)
        .where(
          and(eq(properties.chamberId, ctx.chamber.id), isNull(properties.archivedAt)),
        ),
      tx
        .select({ total: count() })
        .from(units)
        .where(and(eq(units.chamberId, ctx.chamber.id), isNull(units.archivedAt))),
      tx
        .select({ total: count() })
        .from(tenancies)
        .where(
          and(
            eq(tenancies.chamberId, ctx.chamber.id),
            sql`${tenancies.status} IN ('ACTIVE', 'NOTICE_SERVED', 'IN_LITIGATION')`,
          ),
        ),
      tx.execute<{ urgency_bucket: string; total: string }>(sql`
        SELECT urgency_bucket, COUNT(*)::text AS total
        FROM v_tenancy_urgency
        WHERE chamber_id = ${ctx.chamber.id}::uuid
        GROUP BY urgency_bucket
      `),
      tx.execute<{ currency: string; total_minor: string }>(sql`
        SELECT currency, COALESCE(SUM(net_trust_balance_minor), 0)::text AS total_minor
        FROM v_client_trust_balances
        WHERE chamber_id = ${ctx.chamber.id}::uuid
        GROUP BY currency
      `),
    ]);

    return {
      clients: clientCount?.total ?? 0,
      properties: propertyCount?.total ?? 0,
      units: unitCount?.total ?? 0,
      occupied: occupiedCount?.total ?? 0,
      urgencyMap: new Map(
        urgencyRows.map((r) => [r.urgency_bucket, Number(r.total)]),
      ),
      trustBalances: trustRows,
    };
  });

  const vacantUnits = Math.max(0, summary.units - summary.occupied);
  const canWrite = hasPermission(ctx.role, "client:write");

  const urgencyPanels = [
    {
      key: "OVERDUE",
      label: "Overdue / expired",
      tone: "overdue" as const,
      hint: "Review notice status or initiate recovery",
    },
    {
      key: "DUE_1_30",
      label: "Next 1 to 30 days",
      tone: "immediate" as const,
      hint: "Issue formal rent demand or confirm instructions",
    },
    {
      key: "DUE_31_90",
      label: "Next 31 to 90 days",
      tone: "watch" as const,
      hint: "Review rent clauses or prepare notices",
    },
    {
      key: "NOTICE_HORIZON_3_6M",
      label: "Next 3 to 6 months",
      tone: "horizon" as const,
      hint: "6-month statutory Notice to Quit checkpoint",
    },
    {
      key: "ACTIVE_6M_PLUS",
      label: "Beyond 6 months",
      tone: "active" as const,
      hint: "Healthy active tenancies",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 border-b border-[var(--border-hairline)] pb-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--ink-primary)]">
            Command center
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Portfolio health, occupancy, and statutory timeline overview for{" "}
            {ctx.chamber.name}.
          </p>
        </div>
        {canWrite ? (
          <div className="flex items-center gap-2">
            <Link
              href="/clients/new"
              className="inline-flex h-9 items-center rounded-md border border-[var(--border-strong)] bg-[var(--surface-ledger)] px-3.5 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)]"
            >
              Add client
            </Link>
            <Link
              href="/properties/new"
              className="inline-flex h-9 items-center rounded-md bg-[var(--accent-chambers)] px-3.5 text-sm font-medium text-white hover:bg-[var(--accent-chambers-hover)]"
            >
              Add property
            </Link>
          </div>
        ) : null}
      </div>

      {/* Portfolio Occupancy & Trust Summary Strip */}
      <section className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-[var(--border-hairline)] bg-[var(--border-hairline)] lg:grid-cols-5">
        <div className="bg-[var(--surface-ledger)] p-4">
          <p className="text-xs text-[var(--ink-secondary)]">Clients (landlords)</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-[var(--ink-primary)]">
            {summary.clients}
          </p>
        </div>
        <div className="bg-[var(--surface-ledger)] p-4">
          <p className="text-xs text-[var(--ink-secondary)]">Properties</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-[var(--ink-primary)]">
            {summary.properties}
          </p>
        </div>
        <div className="bg-[var(--surface-ledger)] p-4">
          <p className="text-xs text-[var(--ink-secondary)]">Managed units</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-[var(--ink-primary)]">
            {summary.units}
          </p>
        </div>
        <div className="bg-[var(--surface-ledger)] p-4">
          <p className="text-xs text-[var(--ink-secondary)]">Occupied / vacant</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-[var(--ink-primary)]">
            {summary.occupied}
            <span className="text-base font-normal text-[var(--ink-muted)]">
              {" "}
              / {vacantUnits}
            </span>
          </p>
        </div>
        <div className="col-span-2 bg-[var(--surface-ledger)] p-4 lg:col-span-1">
          <p className="text-xs text-[var(--ink-secondary)]">Unremitted client funds</p>
          <div className="mt-1 space-y-0.5">
            {summary.trustBalances.length === 0 ? (
              <p className="text-2xl font-semibold tabular-nums text-[var(--ink-primary)]">
                {formatMinorUnits(0n, ctx.chamber.defaultCurrency)}
              </p>
            ) : (
              summary.trustBalances.map((row) => (
                <p
                  key={row.currency}
                  className="text-xl font-semibold tabular-nums text-[var(--ink-primary)]"
                >
                  {formatMinorUnits(row.total_minor, row.currency)}
                </p>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Dynamic Statutory Expiration Triage */}
      <section className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
        <div className="border-b border-[var(--border-hairline)] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
            Expiration and statutory notice horizon
          </h2>
          <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
            Computed dynamically in {ctx.chamber.timezone} from active lease
            cycle dates.
          </p>
        </div>
        <div className="divide-y divide-[var(--border-hairline)]">
          {urgencyPanels.map((panel) => {
            const countVal = summary.urgencyMap.get(panel.key) ?? 0;
            return (
              <div
                key={panel.key}
                className="flex items-center justify-between gap-4 px-5 py-3.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Badge tone={panel.tone}>{panel.label}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                    {panel.hint}
                  </p>
                </div>
                <span className="text-lg font-semibold tabular-nums text-[var(--ink-primary)]">
                  {countVal}
                </span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
