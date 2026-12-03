import { and, count, eq, isNull, sql } from "drizzle-orm";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { withChamberContext } from "@/db";
import { clients, properties, tenancies, units } from "@/db/schema";
import { formatMinorUnits } from "@/lib/money";
import { hasPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";

type TriageTenancyRow = {
  tenancy_id: string;
  urgency_bucket: string;
  days_until_expiry: number;
  current_cycle_end: string;
  agreed_rent_minor: string;
  currency: string;
  tenant_name: string;
  unit_label: string;
  property_title: string;
};

export default async function DashboardHomePage() {
  const ctx = await requireChamberContext();

  const summary = await withChamberContext(ctx.chamber.id, async (tx) => {
    const [
      [clientCount],
      [propertyCount],
      [unitCount],
      [occupiedCount],
      urgencyRows,
      triageRows,
      trustRows,
    ] = await Promise.all([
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
      tx
        .select({ total: count() })
        .from(units)
        .where(
          and(eq(units.chamberId, ctx.chamber.id), isNull(units.archivedAt)),
        ),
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
      tx.execute<TriageTenancyRow>(sql`
        SELECT
          u.tenancy_id,
          u.urgency_bucket,
          u.days_until_expiry,
          t.current_cycle_end::text,
          t.agreed_rent_minor::text,
          t.currency,
          tn.full_name AS tenant_name,
          un.unit_label,
          p.title AS property_title
        FROM v_tenancy_urgency u
        JOIN tenancies t ON t.id = u.tenancy_id AND t.chamber_id = u.chamber_id
        JOIN tenants tn ON tn.id = t.tenant_id AND tn.chamber_id = t.chamber_id
        JOIN units un ON un.id = t.unit_id AND un.chamber_id = t.chamber_id
        JOIN properties p ON p.id = un.property_id AND p.chamber_id = un.chamber_id
        WHERE u.chamber_id = ${ctx.chamber.id}::uuid
        ORDER BY u.days_until_expiry ASC
        LIMIT 25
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
      triageRows,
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

  const rowsByBucket = new Map<string, TriageTenancyRow[]>();
  for (const row of summary.triageRows) {
    const existing = rowsByBucket.get(row.urgency_bucket) ?? [];
    existing.push(row);
    rowsByBucket.set(row.urgency_bucket, existing);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 border-b border-[var(--border-hairline)] pb-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--ink-primary)]">
            Command center
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Portfolio health, occupancy, and statutory timeline overview for{" "}
            {ctx.chamber.name}. Press{" "}
            <kbd className="rounded border border-[var(--border-hairline)] bg-[var(--surface-ledger)] px-1 py-0.5 text-[11px] font-medium text-[var(--ink-primary)]">
              ⌘K
            </kbd>{" "}
            for instant tenant or unit lookup.
          </p>
        </div>
        {canWrite ? (
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/import"
              className="inline-flex h-9 items-center rounded-md border border-[var(--border-strong)] bg-[var(--surface-ledger)] px-3.5 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)]"
            >
              Import CSV
            </Link>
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
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
              Expiration and statutory notice horizon
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
              Computed dynamically in {ctx.chamber.timezone} from active lease
              cycle dates.
            </p>
          </div>
          <Link
            href="/notices"
            className="text-xs font-medium text-[var(--accent-chambers)] hover:underline"
          >
            Open notice workbench
          </Link>
        </div>
        <div className="divide-y divide-[var(--border-hairline)]">
          {urgencyPanels.map((panel) => {
            const countVal = summary.urgencyMap.get(panel.key) ?? 0;
            const bucketRows = rowsByBucket.get(panel.key) ?? [];
            const showRows =
              panel.key !== "ACTIVE_6M_PLUS" && bucketRows.length > 0;

            return (
              <div key={panel.key} className="px-5 py-3.5">
                <div className="flex items-center justify-between gap-4">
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

                {showRows ? (
                  <div className="mt-3 divide-y divide-[var(--border-hairline)] rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)]">
                    {bucketRows.slice(0, 5).map((t) => (
                      <div
                        key={t.tenancy_id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <Link
                            href={`/tenancies/${t.tenancy_id}`}
                            className="font-medium text-[var(--ink-primary)] hover:text-[var(--accent-chambers)] hover:underline"
                          >
                            {t.tenant_name}
                          </Link>
                          <span className="text-[var(--ink-secondary)]">
                            {" "}
                            · {t.unit_label}, {t.property_title}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 tabular-nums">
                          <span className="text-[var(--ink-secondary)]">
                            Ends {t.current_cycle_end}
                          </span>
                          <span className="font-medium text-[var(--ink-primary)]">
                            {t.days_until_expiry < 0
                              ? `${Math.abs(t.days_until_expiry)}d overdue`
                              : `${t.days_until_expiry}d left`}
                          </span>
                          <Link
                            href={`/tenancies/${t.tenancy_id}`}
                            className="font-medium text-[var(--accent-chambers)] hover:underline"
                          >
                            Action
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
