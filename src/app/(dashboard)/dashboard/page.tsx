import {
  ArrowRight,
  Buildings,
  Key,
  Plus,
  Scales,
  UploadSimple,
  UsersThree,
  Wallet,
} from "@phosphor-icons/react/dist/ssr";
import { and, asc, count, eq, isNull, sql } from "drizzle-orm";
import Link from "next/link";
import { ChamberLaunchpad } from "@/components/domain/chamber-launchpad";
import {
  ActionLink,
  PendingLinkIndicator,
} from "@/components/layout/nav-feedback";
import { Badge } from "@/components/ui/badge";
import { PageReveal } from "@/components/ui/motion";
import { withChamberContext } from "@/db";
import {
  clients,
  ledgerEntries,
  properties,
  remittances,
  tenancies,
  units,
} from "@/db/schema";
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
      [paymentCount],
      [remittanceCount],
      [firstClient],
      [firstProperty],
      [firstTenancy],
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
      tx
        .select({ total: count() })
        .from(ledgerEntries)
        .where(
          and(
            eq(ledgerEntries.chamberId, ctx.chamber.id),
            eq(ledgerEntries.entryType, "RENT_PAYMENT"),
          ),
        ),
      tx
        .select({ total: count() })
        .from(remittances)
        .where(eq(remittances.chamberId, ctx.chamber.id)),
      tx
        .select({ id: clients.id })
        .from(clients)
        .where(
          and(eq(clients.chamberId, ctx.chamber.id), isNull(clients.archivedAt)),
        )
        .orderBy(asc(clients.createdAt))
        .limit(1),
      tx
        .select({ id: properties.id })
        .from(properties)
        .where(
          and(
            eq(properties.chamberId, ctx.chamber.id),
            isNull(properties.archivedAt),
          ),
        )
        .orderBy(asc(properties.createdAt))
        .limit(1),
      tx
        .select({ id: tenancies.id })
        .from(tenancies)
        .where(eq(tenancies.chamberId, ctx.chamber.id))
        .orderBy(asc(tenancies.createdAt))
        .limit(1),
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
      payments: paymentCount?.total ?? 0,
      remittances: remittanceCount?.total ?? 0,
      firstClientId: firstClient?.id ?? null,
      firstPropertyId: firstProperty?.id ?? null,
      firstTenancyId: firstTenancy?.id ?? null,
      urgencyMap: new Map(
        urgencyRows.map((r) => [r.urgency_bucket, Number(r.total)]),
      ),
      triageRows,
      trustBalances: trustRows,
    };
  });

  const vacantUnits = Math.max(0, summary.units - summary.occupied);
  const occupancyPct =
    summary.units > 0 ? Math.round((summary.occupied / summary.units) * 100) : 0;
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
    <PageReveal className="space-y-7">
      {/* Editorial Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-hairline)] pb-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)] sm:text-[28px]">
            Command center
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Portfolio health, occupancy, and statutory timeline overview for{" "}
            <span className="font-medium text-[var(--ink-primary)]">
              {ctx.chamber.name}
            </span>
            .
          </p>
        </div>
        {canWrite ? (
          <div className="flex flex-wrap items-center gap-2">
            <ActionLink href="/import" variant="secondary" size="sm">
              <UploadSimple size={14} weight="regular" />
              Import CSV
            </ActionLink>
            <ActionLink href="/clients/new" variant="secondary" size="sm">
              <Plus size={14} weight="regular" />
              Add client
            </ActionLink>
            <ActionLink href="/properties/new" variant="primary" size="sm">
              <Plus size={14} weight="bold" />
              Add property
            </ActionLink>
          </div>
        ) : null}
      </div>

      {/* Guided 5-Step Chamber Launchpad (auto-hides once all 5 complete) */}
      {canWrite ? (
        <ChamberLaunchpad
          status={{
            hasClient: summary.clients > 0,
            hasPropertyAndUnit: summary.properties > 0 && summary.units > 0,
            hasTenancy: summary.occupied > 0 || summary.firstTenancyId !== null,
            hasPayment: summary.payments > 0,
            hasRemittance: summary.remittances > 0,
            firstClientId: summary.firstClientId,
            firstPropertyId: summary.firstPropertyId,
            firstTenancyId: summary.firstTenancyId,
          }}
        />
      ) : null}

      {/* Portfolio Occupancy & Trust Summary Strip */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Link
          href="/clients"
          className="group rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-4 shadow-[var(--shadow-card)] transition-all duration-150 hover:border-[var(--border-strong)] active:scale-[0.99]"
        >
          <div className="flex items-center justify-between text-[var(--ink-muted)]">
            <span className="text-xs font-medium text-[var(--ink-secondary)]">
              Clients
            </span>
            <div className="flex items-center gap-1.5">
              <PendingLinkIndicator />
              <UsersThree size={16} weight="regular" />
            </div>
          </div>
          <p className="mt-2 font-display text-3xl font-semibold tabular-nums text-[var(--ink-primary)]">
            {summary.clients}
          </p>
          <p className="mt-1 text-[11px] text-[var(--ink-muted)]">
            Retained landlords
          </p>
        </Link>

        <Link
          href="/properties"
          className="group rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-4 shadow-[var(--shadow-card)] transition-all duration-150 hover:border-[var(--border-strong)] active:scale-[0.99]"
        >
          <div className="flex items-center justify-between text-[var(--ink-muted)]">
            <span className="text-xs font-medium text-[var(--ink-secondary)]">
              Properties
            </span>
            <div className="flex items-center gap-1.5">
              <PendingLinkIndicator />
              <Buildings size={16} weight="regular" />
            </div>
          </div>
          <p className="mt-2 font-display text-3xl font-semibold tabular-nums text-[var(--ink-primary)]">
            {summary.properties}
          </p>
          <p className="mt-1 text-[11px] text-[var(--ink-muted)]">
            {summary.units} rentable unit{summary.units === 1 ? "" : "s"}
          </p>
        </Link>

        <Link
          href="/tenancies"
          className="group col-span-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-4 shadow-[var(--shadow-card)] transition-all duration-150 hover:border-[var(--border-strong)] active:scale-[0.99] lg:col-span-1"
        >
          <div className="flex items-center justify-between text-[var(--ink-muted)]">
            <span className="text-xs font-medium text-[var(--ink-secondary)]">
              Occupancy
            </span>
            <div className="flex items-center gap-1.5">
              <PendingLinkIndicator />
              <Key size={16} weight="regular" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="font-display text-3xl font-semibold tabular-nums text-[var(--ink-primary)]">
              {summary.occupied}
            </span>
            <span className="text-xs tabular-nums text-[var(--ink-muted)]">
              / {summary.units} ({vacantUnits} vacant)
            </span>
          </div>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
            <div
              className="h-full rounded-full bg-[var(--accent-chambers)] transition-all duration-500"
              style={{ width: `${occupancyPct}%` }}
            />
          </div>
        </Link>

        <Link
          href="/remittances"
          className="group col-span-2 rounded-xl border border-[var(--accent-brass-border)] bg-[var(--surface-ledger)] p-4 shadow-[var(--shadow-card)] transition-all duration-150 hover:border-[var(--accent-brass)] active:scale-[0.99]"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--ink-secondary)]">
              Unremitted client trust funds
            </span>
            <div className="flex items-center gap-1.5">
              <PendingLinkIndicator />
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--accent-brass-soft)] text-[var(--accent-brass)]">
                <Wallet size={15} weight="regular" />
              </span>
            </div>
          </div>
          <div className="mt-2 space-y-0.5">
            {summary.trustBalances.length === 0 ? (
              <p className="font-display text-3xl font-semibold tabular-nums text-[var(--ink-primary)]">
                {formatMinorUnits(0n, ctx.chamber.defaultCurrency)}
              </p>
            ) : (
              summary.trustBalances.map((row) => (
                <p
                  key={row.currency}
                  className="font-display text-2xl font-semibold tabular-nums text-[var(--accent-chambers)] sm:text-3xl"
                >
                  {formatMinorUnits(row.total_minor, row.currency)}
                </p>
              ))
            )}
          </div>
          <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-brass)]">
            <span>View client remittances</span>
            <ArrowRight size={11} weight="bold" />
          </p>
        </Link>
      </section>

      {/* Dynamic Statutory Expiration Triage */}
      <section className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-4">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-chambers-soft)] text-[var(--accent-chambers)]">
              <Scales size={17} weight="regular" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
                Expiration and statutory notice horizon
              </h2>
              <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                Computed live in {ctx.chamber.timezone} from active lease cycle
                dates.
              </p>
            </div>
          </div>
          <Link
            href="/notices"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-chambers)] hover:underline"
          >
            <span>Open notice workbench</span>
            <ArrowRight size={13} weight="bold" />
            <PendingLinkIndicator />
          </Link>
        </div>

        <div className="divide-y divide-[var(--border-hairline)]">
          {urgencyPanels.map((panel) => {
            const countVal = summary.urgencyMap.get(panel.key) ?? 0;
            const bucketRows = rowsByBucket.get(panel.key) ?? [];
            const showRows =
              panel.key !== "ACTIVE_6M_PLUS" && bucketRows.length > 0;

            return (
              <div key={panel.key} className="px-5 py-4">
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge tone={panel.tone} dot>
                        {panel.label}
                      </Badge>
                    </div>
                    <p className="mt-1.5 text-xs text-[var(--ink-secondary)]">
                      {panel.hint}
                    </p>
                  </div>
                  <span className="font-display text-2xl font-semibold tabular-nums text-[var(--ink-primary)]">
                    {countVal}
                  </span>
                </div>

                {showRows ? (
                  <div className="mt-3 divide-y divide-[var(--border-hairline)] overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)]">
                    {bucketRows.slice(0, 5).map((t) => (
                      <Link
                        key={t.tenancy_id}
                        href={`/tenancies/${t.tenancy_id}`}
                        className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs transition-colors hover:bg-[var(--surface-subtle)]/70"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-[var(--ink-primary)]">
                            {t.tenant_name}
                          </span>
                          <span className="text-[var(--ink-secondary)]">
                            {" "}
                            · {t.unit_label}, {t.property_title}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 tabular-nums">
                          <span className="text-[var(--ink-secondary)]">
                            Ends {t.current_cycle_end}
                          </span>
                          <span className="font-semibold text-[var(--ink-primary)]">
                            {t.days_until_expiry < 0
                              ? `${Math.abs(t.days_until_expiry)}d overdue`
                              : `${t.days_until_expiry}d left`}
                          </span>
                          <span className="inline-flex items-center gap-1 font-semibold text-[var(--accent-chambers)]">
                            Open
                            <ArrowRight size={11} weight="bold" />
                            <PendingLinkIndicator />
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>
    </PageReveal>
  );
}
