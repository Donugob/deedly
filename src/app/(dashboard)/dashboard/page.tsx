import {
  ArrowRight,
  CaretRight,
  Plus,
  UploadSimple,
} from "@phosphor-icons/react/dist/ssr";
import { and, asc, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import Link from "next/link";
import { ChamberLaunchpad } from "@/components/domain/chamber-launchpad";
import {
  PendingReviewsCard,
  type PendingReviewItem,
} from "@/components/domain/pending-reviews-card";
import { SamplePortfolioCard } from "@/components/domain/sample-portfolio-card";
import { SupportMilestoneCard } from "@/components/domain/support-milestone-card";
import { VerifyEmailBanner } from "@/components/domain/verify-email-banner";
import {
  ActionLink,
  PendingLinkIndicator,
} from "@/components/layout/nav-feedback";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { withChamberContext } from "@/db";
import {
  clients,
  ledgerEntries,
  properties,
  remittances,
  statutoryNotices,
  tenancies,
  tenants,
  units,
  users,
} from "@/db/schema";
import { formatDisplayDate } from "@/lib/dates";
import { formatNoticeType } from "@/lib/labels";
import { formatMinorUnits } from "@/lib/money";
import {
  canAccessImport,
  canAccessRemittances,
  canManageChamber,
  canManageSamplePortfolio,
  hasPermission,
} from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { getChamberSampleState } from "@/modules/demo/service";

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
  const canVerifyNotice = hasPermission(
    ctx.role,
    "notice:verify",
    ctx.chamber.rolePermissions,
  );
  const canApproveRemittance = hasPermission(
    ctx.role,
    "remittance:approve",
    ctx.chamber.rolePermissions,
  );

  const summary = await withChamberContext(ctx.chamber.id, async (tx) => {
    const [
      [clientCount],
      [propertyCount],
      [unitCount],
      [occupiedCount],
      [paymentCount],
      [remittanceCount],
      [paidRemittanceCount],
      [firstClient],
      [firstProperty],
      [firstTenancy],
      sampleState,
      urgencyRows,
      triageRows,
      trustRows,
      pendingNoticeRows,
      pendingRemittanceRows,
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
        .select({ total: count() })
        .from(remittances)
        .where(
          and(
            eq(remittances.chamberId, ctx.chamber.id),
            eq(remittances.status, "PAID"),
          ),
        ),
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
      getChamberSampleState(tx, ctx.chamber.id),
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
      canVerifyNotice
        ? tx
            .select({
              id: statutoryNotices.id,
              tenancyId: statutoryNotices.tenancyId,
              noticeType: statutoryNotices.noticeType,
              createdAt: statutoryNotices.createdAt,
              draftedBy: statutoryNotices.draftedBy,
              draftedByName: users.fullName,
              tenantName: tenants.fullName,
              unitLabel: units.unitLabel,
              propertyTitle: properties.title,
            })
            .from(statutoryNotices)
            .innerJoin(
              tenancies,
              and(
                eq(tenancies.id, statutoryNotices.tenancyId),
                eq(tenancies.chamberId, statutoryNotices.chamberId),
              ),
            )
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
            .leftJoin(users, eq(users.id, statutoryNotices.draftedBy))
            .where(
              and(
                eq(statutoryNotices.chamberId, ctx.chamber.id),
                eq(statutoryNotices.status, "DRAFT"),
                inArray(statutoryNotices.noticeType, [
                  "NOTICE_TO_QUIT",
                  "SEVEN_DAY_INTENTION",
                ]),
                isNull(statutoryNotices.counselVerifiedAt),
              ),
            )
            .orderBy(desc(statutoryNotices.createdAt))
            .limit(10)
        : Promise.resolve([]),
      canApproveRemittance
        ? tx
            .select({
              id: remittances.id,
              statementNumber: remittances.statementNumber,
              status: remittances.status,
              netPayoutMinor: remittances.netPayoutMinor,
              currency: remittances.currency,
              createdAt: remittances.createdAt,
              preparedBy: remittances.preparedBy,
              preparedByName: users.fullName,
              clientName: clients.fullName,
            })
            .from(remittances)
            .innerJoin(
              clients,
              and(
                eq(clients.id, remittances.clientId),
                eq(clients.chamberId, remittances.chamberId),
              ),
            )
            .leftJoin(users, eq(users.id, remittances.preparedBy))
            .where(
              and(
                eq(remittances.chamberId, ctx.chamber.id),
                inArray(remittances.status, ["DRAFT", "APPROVED"]),
              ),
            )
            .orderBy(desc(remittances.createdAt))
            .limit(10)
        : Promise.resolve([]),
    ]);

    return {
      clients: clientCount?.total ?? 0,
      properties: propertyCount?.total ?? 0,
      units: unitCount?.total ?? 0,
      occupied: occupiedCount?.total ?? 0,
      payments: paymentCount?.total ?? 0,
      remittances: remittanceCount?.total ?? 0,
      paidRemittances: paidRemittanceCount?.total ?? 0,
      firstClientId: firstClient?.id ?? null,
      firstPropertyId: firstProperty?.id ?? null,
      firstTenancyId: firstTenancy?.id ?? null,
      sampleState,
      urgencyMap: new Map(
        urgencyRows.map((r) => [r.urgency_bucket, Number(r.total)]),
      ),
      triageRows,
      trustBalances: trustRows,
      pendingNoticeRows,
      pendingRemittanceRows,
    };
  });

  const pendingReviews: PendingReviewItem[] = [
    ...summary.pendingNoticeRows.map((row) => ({
      id: row.id,
      kind: "NOTICE" as const,
      title: formatNoticeType(row.noticeType),
      subtitle: `${row.tenantName} · ${row.unitLabel}, ${row.propertyTitle}`,
      badgeLabel: "Needs Counsel approval",
      submittedByLabel:
        row.draftedBy === ctx.user.id
          ? "Submitted by you"
          : `Submitted by ${row.draftedByName || "a team member"}`,
      submittedAtIso: row.createdAt.toISOString().slice(0, 10),
      href: `/tenancies/${row.tenancyId}?tab=notices&review=${row.id}`,
      ctaLabel: "Review & approve",
    })),
    ...summary.pendingRemittanceRows.map((row) => ({
      id: row.id,
      kind: "REMITTANCE" as const,
      title: `Landlord payout · ${row.clientName}`,
      subtitle: `Statement ${row.statementNumber}`,
      badgeLabel: row.status === "APPROVED" ? "Ready to pay out" : "Draft payout",
      submittedByLabel:
        row.preparedBy === ctx.user.id
          ? "Prepared by you"
          : `Prepared by ${row.preparedByName || "a team member"}`,
      submittedAtIso: row.createdAt.toISOString().slice(0, 10),
      href: `/remittances/${row.id}`,
      ctaLabel: "Review payout",
      amountFormatted: formatMinorUnits(row.netPayoutMinor, row.currency),
    })),
  ].sort((a, b) => b.submittedAtIso.localeCompare(a.submittedAtIso));

  const vacantUnits = Math.max(0, summary.units - summary.occupied);
  const occupancyPct =
    summary.units > 0 ? Math.round((summary.occupied / summary.units) * 100) : 0;
  const canWriteClient = hasPermission(ctx.role, "client:write", ctx.chamber.rolePermissions);
  const canWriteProperty = hasPermission(ctx.role, "property:write", ctx.chamber.rolePermissions);
  const canWriteTenancy = hasPermission(ctx.role, "tenancy:write", ctx.chamber.rolePermissions);
  const canLogPayment = hasPermission(ctx.role, "payment:log", ctx.chamber.rolePermissions);
  const canPrepareRemittance = hasPermission(ctx.role, "remittance:prepare", ctx.chamber.rolePermissions);
  const canManageChamberProfile = canManageChamber(ctx.permissions);
  const canImport = canAccessImport(ctx.permissions);
  const canManageSamples = canManageSamplePortfolio(ctx.permissions);
  const canOpenRemittances = canAccessRemittances(ctx.permissions);
  const hasHeaderActions = canImport || canWriteClient || canWriteProperty;
  const hasLaunchpadAccess =
    canManageChamberProfile ||
    canWriteClient ||
    canWriteProperty ||
    canWriteTenancy ||
    canLogPayment ||
    canPrepareRemittance;

  const urgencyPanels = [
    {
      key: "OVERDUE",
      label: "Overdue / expired",
      tone: "overdue" as const,
      stripe: "border-l-[var(--status-overdue-fg)]",
      hint: "Review notice status or initiate recovery",
    },
    {
      key: "DUE_1_30",
      label: "Next 1 to 30 days",
      tone: "immediate" as const,
      stripe: "border-l-[var(--status-immediate-fg)]",
      hint: "Issue formal rent demand or confirm instructions",
    },
    {
      key: "DUE_31_90",
      label: "Next 31 to 90 days",
      tone: "watch" as const,
      stripe: "border-l-[var(--status-watch-fg)]",
      hint: "Review rent clauses or prepare notices",
    },
    {
      key: "NOTICE_HORIZON_3_6M",
      label: "Next 3 to 6 months",
      tone: "horizon" as const,
      stripe: "border-l-[var(--status-horizon-fg)]",
      hint: "6-month statutory Notice to Quit checkpoint",
    },
    {
      key: "ACTIVE_6M_PLUS",
      label: "Beyond 6 months",
      tone: "active" as const,
      stripe: "border-l-[var(--status-active-fg)]",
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
    <div className="space-y-7">
      {!ctx.user.emailVerified ? (
        <VerifyEmailBanner email={ctx.user.email} />
      ) : null}

      <PageHeader
        title="Overview"
        subtitle={
          <>
            Portfolio health, occupancy, and upcoming rent &amp; notice dates
            for{" "}
            <span className="font-medium text-[var(--ink-primary)]">
              {ctx.chamber.name}
            </span>
            .
          </>
        }
        actions={
          hasHeaderActions ? (
            <>
              {canImport ? (
                <ActionLink
                  href="/import"
                  variant="ghost"
                  size="sm"
                  className="hidden sm:inline-flex"
                >
                  <UploadSimple size={15} weight="regular" />
                  <span>Import</span>
                </ActionLink>
              ) : null}
              {canWriteClient ? (
                <ActionLink href="/clients/new" variant="secondary" size="sm">
                  <Plus size={14} weight="regular" />
                  <span>Add landlord</span>
                </ActionLink>
              ) : null}
              {canWriteProperty ? (
                <ActionLink href="/properties/new" variant="primary" size="sm">
                  <Plus size={14} weight="bold" />
                  <span>Add property</span>
                </ActionLink>
              ) : null}
            </>
          ) : undefined
        }
      />

      {/* Sample Portfolio Banner (One-time empty chamber helper or Clear Sample strip) */}
      {canManageSamples ? (
        <SamplePortfolioCard
          canLoadSample={summary.sampleState.canLoadSample}
          hasSampleData={summary.sampleState.hasSampleData}
        />
      ) : null}

      {/* Guided Chamber Launchpad (auto-hides once complete or dismissed) */}
      {hasLaunchpadAccess ? (
        <ChamberLaunchpad
          status={{
            chamberId: ctx.chamber.id,
            hasChamberProfile: Boolean(
              ctx.chamber.bankAccountNumber ||
                ctx.chamber.letterheadHeader ||
                ctx.chamber.logoUrl,
            ),
            hasClient: summary.clients > 0,
            hasPropertyAndUnit: summary.properties > 0 && summary.units > 0,
            hasTenancy: summary.occupied > 0 || summary.firstTenancyId !== null,
            hasPayment: summary.payments > 0,
            hasRemittance: summary.remittances > 0,
            firstClientId: summary.firstClientId,
            firstPropertyId: summary.firstPropertyId,
            firstTenancyId: summary.firstTenancyId,
          }}
          capabilities={{
            canManageChamber: canManageChamberProfile,
            canWriteClient,
            canWriteProperty,
            canWriteTenancy,
            canLogPayment,
            canPrepareRemittance,
            canImport,
          }}
        />
      ) : null}

      {/* Pending Reviews / Approvals Inbox (Role-Aware) */}
      <PendingReviewsCard items={pendingReviews} />

      {/* Unified Hairline Portfolio & Trust Summary Strip */}
      <section className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
        <div className="grid grid-cols-2 divide-y divide-[var(--border-hairline)] lg:grid-cols-[1.45fr_1fr_0.85fr_0.85fr] lg:divide-x lg:divide-y-0">
          {/* Primary Fiduciary Cash Position (Anchored first on mobile & desktop) */}
          <Link
            href={canOpenRemittances ? "/remittances" : "/ledger"}
            className="group col-span-2 flex flex-col justify-between p-5 transition-colors hover:bg-[var(--surface-canvas)]/70 active:bg-[var(--surface-subtle)] lg:col-span-1"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--ink-secondary)]">
                Owed to landlords
              </span>
              <PendingLinkIndicator />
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
            <p className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-brass)]">
              <span>View landlord payouts</span>
              <ArrowRight size={12} weight="bold" />
            </p>
          </Link>

          {/* Occupancy */}
          <Link
            href="/tenancies"
            className="group col-span-2 flex flex-col justify-between p-5 transition-colors hover:bg-[var(--surface-canvas)]/70 active:bg-[var(--surface-subtle)] lg:col-span-1"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--ink-secondary)]">
                Occupancy
              </span>
              <PendingLinkIndicator />
            </div>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="font-display text-3xl font-semibold tabular-nums text-[var(--ink-primary)]">
                {summary.occupied}
              </span>
              <span className="text-xs tabular-nums text-[var(--ink-muted)]">
                of {summary.units} ({vacantUnits} vacant)
              </span>
            </div>
            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
              <div
                className="h-full w-full origin-left rounded-full bg-[var(--accent-chambers)] transition-transform duration-500"
                style={{
                  transform: `scaleX(${Math.max(0, Math.min(1, occupancyPct / 100))})`,
                }}
              />
            </div>
          </Link>

          {/* Properties */}
          <Link
            href="/properties"
            className="group flex flex-col justify-between border-r border-[var(--border-hairline)] p-5 transition-colors hover:bg-[var(--surface-canvas)]/70 active:bg-[var(--surface-subtle)] lg:border-r-0"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--ink-secondary)]">
                Properties
              </span>
              <PendingLinkIndicator />
            </div>
            <p className="mt-2 font-display text-3xl font-semibold tabular-nums text-[var(--ink-primary)]">
              {summary.properties}
            </p>
            <p className="mt-1.5 text-xs text-[var(--ink-muted)]">
              {summary.units} rentable unit{summary.units === 1 ? "" : "s"}
            </p>
          </Link>

          {/* Landlords */}
          <Link
            href="/clients"
            className="group flex flex-col justify-between p-5 transition-colors hover:bg-[var(--surface-canvas)]/70 active:bg-[var(--surface-subtle)]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--ink-secondary)]">
                Landlords
              </span>
              <PendingLinkIndicator />
            </div>
            <p className="mt-2 font-display text-3xl font-semibold tabular-nums text-[var(--ink-primary)]">
              {summary.clients}
            </p>
            <p className="mt-1.5 text-xs text-[var(--ink-muted)]">
              Retained clients
            </p>
          </Link>
        </div>
      </section>

      {/* Quiet, one-time appreciation note after real chamber milestones */}
      <SupportMilestoneCard
        chamberId={ctx.chamber.id}
        eligible={
          !summary.sampleState.hasSampleData &&
          (summary.paidRemittances >= 1 || summary.payments >= 3)
        }
      />

      {/* Dynamic Statutory Expiration Triage */}
      <section className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
              Upcoming rent expiries &amp; notice deadlines
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
              Updated automatically from active lease dates so you never miss a
              statutory cutoff.
            </p>
          </div>
          <Link
            href="/notices"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-chambers)] hover:underline"
          >
            <span>Open notices</span>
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
              <div key={panel.key} className={`border-l-[3px] ${panel.stripe}`}>
                <div className="flex items-center justify-between gap-4 px-5 py-3.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge tone={panel.tone} dot>
                        {panel.label}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                      {panel.hint}
                    </p>
                  </div>
                  <span className="font-display text-2xl font-semibold tabular-nums text-[var(--ink-primary)]">
                    {countVal}
                  </span>
                </div>

                {showRows ? (
                  <div className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)] bg-[var(--surface-canvas)]/55">
                    {bucketRows.slice(0, 5).map((t) => (
                      <Link
                        key={t.tenancy_id}
                        href={`/tenancies/${t.tenancy_id}`}
                        className="flex items-center justify-between gap-3 px-5 py-3 text-xs transition-colors hover:bg-[var(--surface-subtle)]/70 active:bg-[var(--surface-subtle)]"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[var(--ink-primary)]">
                            {t.tenant_name}
                          </p>
                          <p className="truncate text-[var(--ink-secondary)]">
                            {t.unit_label}, {t.property_title}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-3 tabular-nums">
                          <div className="text-right">
                            <p className="font-semibold text-[var(--ink-primary)]">
                              {t.days_until_expiry < 0
                                ? `${Math.abs(t.days_until_expiry)}d overdue`
                                : `${t.days_until_expiry}d left`}
                            </p>
                            <p className="text-[var(--ink-muted)]">
                              {formatDisplayDate(t.current_cycle_end)}
                            </p>
                          </div>
                          <CaretRight
                            size={14}
                            weight="bold"
                            className="text-[var(--ink-muted)]"
                          />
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
    </div>
  );
}
