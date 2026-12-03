import { and, desc, eq, sql } from "drizzle-orm";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { withChamberContext } from "@/db";
import {
  properties,
  statutoryNotices,
  tenancies,
  tenants,
  units,
} from "@/db/schema";
import { todayIsoUtc } from "@/lib/dates";
import { requireChamberContext } from "@/lib/session";
import { calculateNoticeToQuitWindow } from "@/lib/statutory-notices";

export default async function NoticesWorkbenchPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const ctx = await requireChamberContext();
  const { status: statusFilter } = await searchParams;
  const todayIso = todayIsoUtc();

  const { allNotices, horizonTenancies } = await withChamberContext(
    ctx.chamber.id,
    async (tx) => {
      const [noticeRows, urgencyRows] = await Promise.all([
        tx
          .select({
            notice: statutoryNotices,
            tenancy: tenancies,
            tenant: tenants,
            unit: units,
            property: properties,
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
          .where(eq(statutoryNotices.chamberId, ctx.chamber.id))
          .orderBy(desc(statutoryNotices.createdAt)),
        tx.execute<{
          tenancy_id: string;
          urgency_bucket: string;
          days_until_expiry: number;
          current_cycle_start: string;
          current_cycle_end: string;
          tenancy_type: string;
          jurisdiction_state: string;
          requires_notice_to_quit: boolean;
          notice_period_value: number | null;
          notice_period_unit: string | null;
          anniversary_rule_applies: boolean;
          tenant_name: string;
          unit_label: string;
          property_title: string;
        }>(sql`
          SELECT
            u.tenancy_id,
            u.urgency_bucket,
            u.days_until_expiry,
            t.current_cycle_start::text,
            t.current_cycle_end::text,
            t.tenancy_type,
            t.jurisdiction_state,
            t.requires_notice_to_quit,
            t.notice_period_value,
            t.notice_period_unit,
            t.anniversary_rule_applies,
            tn.full_name AS tenant_name,
            un.unit_label,
            p.title AS property_title
          FROM v_tenancy_urgency u
          JOIN tenancies t ON t.id = u.tenancy_id AND t.chamber_id = u.chamber_id
          JOIN tenants tn ON tn.id = t.tenant_id AND tn.chamber_id = t.chamber_id
          JOIN units un ON un.id = t.unit_id AND un.chamber_id = t.chamber_id
          JOIN properties p ON p.id = un.property_id AND p.chamber_id = un.chamber_id
          WHERE u.chamber_id = ${ctx.chamber.id}::uuid
            AND u.urgency_bucket IN ('OVERDUE', 'DUE_1_30', 'DUE_31_90', 'NOTICE_HORIZON_3_6M')
          ORDER BY u.days_until_expiry ASC
          LIMIT 30
        `),
      ]);

      return { allNotices: noticeRows, horizonTenancies: urgencyRows };
    },
  );

  const filteredNotices =
    statusFilter && statusFilter !== "ALL"
      ? allNotices.filter((r) => r.notice.status === statusFilter)
      : allNotices;

  const filterTabs = ["ALL", "DRAFT", "SERVED", "EXPIRED", "WAIVED"] as const;

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border-hairline)] pb-4">
        <h1 className="text-xl font-semibold tracking-tight text-[var(--ink-primary)]">
          Statutory notice workbench
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
          Track Nigerian statutory Notice to Quit windows, Counsel verification,
          and Stage 2 Seven-Day Intention notices across all active tenancies.
        </p>
      </div>

      {/* Upcoming Statutory Cutoffs */}
      <section className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
        <div className="border-b border-[var(--border-hairline)] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
            Tenancies within statutory notice or renewal window ({horizonTenancies.length})
          </h2>
          <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
            Open any tenancy file to calculate exact dates, draft a notice, or
            log service.
          </p>
        </div>
        {horizonTenancies.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title="No tenancies in the immediate notice horizon"
              description="Active tenancies approaching expiration or the 6-month statutory notice checkpoint will appear here automatically."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-xs font-medium text-[var(--ink-secondary)]">
                  <th className="px-4 py-2.5">Tenant &amp; premises</th>
                  <th className="px-4 py-2.5">Cycle end</th>
                  <th className="px-4 py-2.5">Notice cutoff</th>
                  <th className="px-4 py-2.5">Urgency</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {horizonTenancies.map((row) => {
                  const calc = calculateNoticeToQuitWindow({
                    tenancyType: row.tenancy_type as
                      | "YEARLY"
                      | "HALF_YEARLY"
                      | "QUARTERLY"
                      | "MONTHLY"
                      | "FIXED_TERM",
                    jurisdictionState: row.jurisdiction_state,
                    currentCycleStart: row.current_cycle_start,
                    currentCycleEnd: row.current_cycle_end,
                    requiresNoticeToQuit: row.requires_notice_to_quit,
                    noticePeriodValue: row.notice_period_value,
                    noticePeriodUnit: row.notice_period_unit as
                      | "MONTHS"
                      | "WEEKS"
                      | "DAYS"
                      | null,
                    anniversaryRuleApplies: row.anniversary_rule_applies,
                    asOfDate: todayIso,
                  });

                  const tone =
                    row.urgency_bucket === "OVERDUE"
                      ? "overdue"
                      : row.urgency_bucket === "DUE_1_30"
                        ? "immediate"
                        : row.urgency_bucket === "DUE_31_90"
                          ? "watch"
                          : "horizon";

                  return (
                    <tr key={row.tenancy_id}>
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-[var(--ink-primary)]">
                          {row.tenant_name}
                        </p>
                        <p className="text-xs text-[var(--ink-secondary)]">
                          {row.unit_label}, {row.property_title}
                        </p>
                      </td>
                      <td className="px-4 py-2.5 tabular-nums text-xs text-[var(--ink-primary)]">
                        {row.current_cycle_end}
                      </td>
                      <td className="px-4 py-2.5 tabular-nums text-xs">
                        {calc.requiresNoticeToQuit ? (
                          <span
                            className={
                              calc.missedCurrentCycleWindow
                                ? "font-medium text-[var(--status-overdue-fg)]"
                                : "text-[var(--ink-primary)]"
                            }
                          >
                            {calc.latestServiceDate}
                            {calc.missedCurrentCycleWindow ? " (missed)" : ""}
                          </span>
                        ) : (
                          <span className="text-[var(--ink-muted)]">
                            Fixed-term (7-Day after expiry)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge tone={tone}>
                          {row.days_until_expiry < 0
                            ? `${Math.abs(row.days_until_expiry)}d overdue`
                            : `${row.days_until_expiry}d remaining`}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <Link
                          href={`/tenancies/${row.tenancy_id}`}
                          className="text-xs font-medium text-[var(--accent-chambers)] hover:underline"
                        >
                          Manage notices
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Issued & Drafted Notices Register */}
      <section className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
            Notices register ({filteredNotices.length})
          </h2>
          <div className="flex flex-wrap items-center gap-1">
            {filterTabs.map((tab) => {
              const active =
                (statusFilter ?? "ALL") === tab;
              return (
                <Link
                  key={tab}
                  href={tab === "ALL" ? "/notices" : `/notices?status=${tab}`}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "bg-[var(--accent-chambers)] text-white"
                      : "text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)]"
                  }`}
                >
                  {tab === "ALL"
                    ? "All"
                    : tab.charAt(0) + tab.slice(1).toLowerCase()}
                </Link>
              );
            })}
          </div>
        </div>

        {filteredNotices.length === 0 ? (
          <p className="px-5 py-6 text-sm text-[var(--ink-secondary)]">
            No notices match the selected filter.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-xs font-medium text-[var(--ink-secondary)]">
                  <th className="px-4 py-2.5">Notice type</th>
                  <th className="px-4 py-2.5">Tenant &amp; premises</th>
                  <th className="px-4 py-2.5">Served / expires</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Files</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {filteredNotices.map(({ notice, tenancy, tenant, unit, property }) => (
                  <tr key={notice.id}>
                    <td className="px-4 py-2.5">
                      <p className="text-xs font-semibold text-[var(--ink-primary)]">
                        {notice.noticeType.replaceAll("_", " ")}
                      </p>
                      {notice.counselVerifiedBy ? (
                        <p className="text-[11px] text-[var(--status-active-fg)]">
                          Counsel verified
                        </p>
                      ) : notice.noticeType !== "RENEWAL_DEMAND" ? (
                        <p className="text-[11px] text-[var(--status-watch-fg)]">
                          Pending verification
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-2.5">
                      <Link
                        href={`/tenancies/${tenancy.id}`}
                        className="font-medium text-[var(--accent-chambers)] hover:underline"
                      >
                        {tenant.fullName}
                      </Link>
                      <p className="text-xs text-[var(--ink-secondary)]">
                        {unit.unitLabel}, {property.title}
                      </p>
                    </td>
                    <td className="px-4 py-2.5 tabular-nums text-xs text-[var(--ink-secondary)]">
                      <div>Served: {notice.servedDate ?? "—"}</div>
                      <div>Expires: {notice.expiresDate ?? "—"}</div>
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge
                        tone={
                          notice.status === "SERVED"
                            ? "immediate"
                            : notice.status === "EXPIRED"
                              ? "overdue"
                              : notice.status === "DRAFT"
                                ? "watch"
                                : "neutral"
                        }
                      >
                        {notice.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="flex items-center justify-end gap-3">
                        <a
                          href={`/api/notices/${notice.id}/pdf`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-medium text-[var(--accent-chambers)] hover:underline"
                        >
                          PDF
                        </a>
                        <Link
                          href={`/tenancies/${tenancy.id}`}
                          className="text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                        >
                          Open file
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
