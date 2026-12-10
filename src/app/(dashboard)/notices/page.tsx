import { FilePdf, Gavel } from "@phosphor-icons/react/dist/ssr";
import { and, desc, eq, sql } from "drizzle-orm";
import Link from "next/link";
import { TenancyActionPickerButton } from "@/components/layout/quick-action-menu";
import { AccessDenied } from "@/components/ui/access-denied";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageReveal } from "@/components/ui/motion";
import { withChamberContext } from "@/db";
import {
  properties,
  statutoryNotices,
  tenancies,
  tenants,
  units,
} from "@/db/schema";
import { formatDisplayDate, todayIsoUtc } from "@/lib/dates";
import { formatNoticeStatus, formatNoticeType } from "@/lib/labels";
import { canAccessNotices, hasPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { calculateNoticeToQuitWindow } from "@/lib/statutory-notices";

export default async function NoticesWorkbenchPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const ctx = await requireChamberContext();
  if (!canAccessNotices(ctx.permissions)) {
    return (
      <AccessDenied
        role={ctx.role}
        section="Legal notices"
        description="Statutory notice drafting and timelines are restricted to legal staff. Ask Principal Counsel if your role needs access."
      />
    );
  }
  const canDraft = hasPermission(ctx.role, "notice:draft", ctx.chamber.rolePermissions);
  const canVerify = hasPermission(ctx.role, "notice:verify", ctx.chamber.rolePermissions);
  const { status: statusFilter } = await searchParams;
  const todayIso = todayIsoUtc();

  const { allNotices, horizonTenancies } = await withChamberContext(
    ctx.chamber.id,
    async (tx) => {
      const [noticeRows, urgencyRows] = await Promise.all([
        tx
          .select({
            notice: {
              id: statutoryNotices.id,
              noticeType: statutoryNotices.noticeType,
              status: statutoryNotices.status,
              issuedDate: statutoryNotices.issuedDate,
              servedDate: statutoryNotices.servedDate,
              expiresDate: statutoryNotices.expiresDate,
              counselVerifiedBy: statutoryNotices.counselVerifiedBy,
              counselVerifiedAt: statutoryNotices.counselVerifiedAt,
              landlordInstructionRef: statutoryNotices.landlordInstructionRef,
              createdAt: statutoryNotices.createdAt,
            },
            tenancy: {
              id: tenancies.id,
            },
            tenant: {
              fullName: tenants.fullName,
            },
            unit: {
              unitLabel: units.unitLabel,
            },
            property: {
              title: properties.title,
            },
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
          .orderBy(desc(statutoryNotices.createdAt))
          .limit(150),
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
    <PageReveal className="space-y-6">
      <div className="flex flex-col justify-between gap-3 border-b border-[var(--border-hairline)] pb-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)] sm:text-[26px]">
            Notices
          </h1>
                        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Track statutory Notice to Quit deadlines, Counsel approval, and
            7-Day Owner&apos;s Intention notices across active tenants.
          </p>
        </div>
        {canDraft ? (
          <TenancyActionPickerButton mode="notice" label="Draft notice" />
        ) : null}
      </div>

      {/* Upcoming Statutory Cutoffs */}
      <section className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
        <div className="border-b border-[var(--border-hairline)] px-5 py-4">
          <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
            Tenancies within statutory notice or renewal window (
            {horizonTenancies.length})
          </h2>
          <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
            Open any tenancy file to calculate exact dates, draft a notice, or
            log service.
          </p>
        </div>

        {horizonTenancies.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<Gavel size={22} weight="regular" />}
              title="No tenancies in the immediate notice horizon"
              description="Active tenancies approaching expiration or the 6-month statutory notice checkpoint will appear here automatically."
            />
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="divide-y divide-[var(--border-hairline)] md:hidden">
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
                  <Link
                    key={row.tenancy_id}
                    href={`/tenancies/${row.tenancy_id}`}
                    className="block p-4 transition-colors hover:bg-[var(--surface-canvas)]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--accent-chambers)]">
                          {row.tenant_name}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                          {row.unit_label}, {row.property_title}
                        </p>
                      </div>
                      <Badge tone={tone} dot>
                        {row.days_until_expiry < 0
                          ? `${Math.abs(row.days_until_expiry)}d overdue`
                          : `${row.days_until_expiry}d left`}
                      </Badge>
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs tabular-nums text-[var(--ink-secondary)]">
                      <span>
                        Cycle end: {formatDisplayDate(row.current_cycle_end)}
                      </span>
                      <span>
                        Cutoff:{" "}
                        {calc.requiresNoticeToQuit
                          ? `${formatDisplayDate(calc.latestServiceDate)}${calc.missedCurrentCycleWindow ? " (missed)" : ""}`
                          : "Fixed-term"}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-xs font-medium text-[var(--ink-secondary)]">
                    <th className="px-4 py-3">Tenant &amp; premises</th>
                    <th className="px-4 py-3">Cycle end</th>
                    <th className="px-4 py-3">Notice cutoff</th>
                    <th className="px-4 py-3">Urgency</th>
                    <th className="px-4 py-3 text-right">Action</th>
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
                      <tr
                        key={row.tenancy_id}
                        className="transition-colors hover:bg-[var(--surface-canvas)]/70"
                      >
                        <td className="px-4 py-3">
                          <p className="font-medium text-[var(--ink-primary)]">
                            {row.tenant_name}
                          </p>
                          <p className="text-xs text-[var(--ink-secondary)]">
                            {row.unit_label}, {row.property_title}
                          </p>
                        </td>
                        <td className="px-4 py-3 tabular-nums text-xs text-[var(--ink-primary)]">
                          {formatDisplayDate(row.current_cycle_end)}
                        </td>
                        <td className="px-4 py-3 tabular-nums text-xs">
                          {calc.requiresNoticeToQuit ? (
                            <span
                              className={
                                calc.missedCurrentCycleWindow
                                  ? "font-medium text-[var(--status-overdue-fg)]"
                                  : "text-[var(--ink-primary)]"
                              }
                            >
                              {formatDisplayDate(calc.latestServiceDate)}
                              {calc.missedCurrentCycleWindow ? " (missed)" : ""}
                            </span>
                          ) : (
                            <span className="text-[var(--ink-muted)]">
                              Fixed-term (7-Day after expiry)
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={tone} dot>
                            {row.days_until_expiry < 0
                              ? `${Math.abs(row.days_until_expiry)}d overdue`
                              : `${row.days_until_expiry}d remaining`}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Link
                            href={`/tenancies/${row.tenancy_id}`}
                            className="text-xs font-semibold text-[var(--accent-chambers)] hover:underline"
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
          </>
        )}
      </section>

      {/* Issued & Drafted Notices Register */}
      <section className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
        <div className="flex flex-col gap-3 border-b border-[var(--border-hairline)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
            Notices register ({filteredNotices.length})
          </h2>
          <div className="no-scrollbar -mx-5 flex items-center gap-1.5 overflow-x-auto px-5 sm:mx-0 sm:flex-wrap sm:px-0">
            {filterTabs.map((tab) => {
              const active = (statusFilter ?? "ALL") === tab;
              return (
                <Link
                  key={tab}
                  href={tab === "ALL" ? "/notices" : `/notices?status=${tab}`}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "bg-[var(--accent-chambers)] text-white"
                      : "border border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {tab === "ALL" ? "All" : formatNoticeStatus(tab)}
                </Link>
              );
            })}
          </div>
        </div>

        {filteredNotices.length === 0 ? (
          <p className="px-5 py-7 text-sm text-[var(--ink-secondary)]">
            No notices match the selected filter.
          </p>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="divide-y divide-[var(--border-hairline)] md:hidden">
              {filteredNotices.map(
                ({ notice, tenancy, tenant, unit, property }) => (
                  <div key={notice.id} className="space-y-2 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[var(--ink-primary)]">
                          {formatNoticeType(notice.noticeType)}
                        </p>
                        <Link
                          href={
                            notice.status === "DRAFT"
                              ? `/tenancies/${tenancy.id}?tab=notices&review=${notice.id}`
                              : `/tenancies/${tenancy.id}?tab=notices`
                          }
                          className="mt-0.5 block text-sm font-medium text-[var(--accent-chambers)] hover:underline"
                        >
                          {tenant.fullName}
                        </Link>
                        <p className="text-xs text-[var(--ink-secondary)]">
                          {unit.unitLabel}, {property.title}
                        </p>
                      </div>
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
                        dot
                      >
                        {formatNoticeStatus(notice.status)}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between border-t border-[var(--border-hairline)] pt-2 text-xs">
                      <span className="tabular-nums text-[var(--ink-secondary)]">
                        Expires: {formatDisplayDate(notice.expiresDate)}
                      </span>
                      <div className="flex items-center gap-3">
                        {notice.status === "DRAFT" ? (
                          <Link
                            href={`/tenancies/${tenancy.id}?tab=notices&review=${notice.id}`}
                            className="font-semibold text-[var(--accent-chambers)] hover:underline"
                          >
                            {canVerify &&
                            notice.noticeType !== "RENEWAL_DEMAND" &&
                            !notice.counselVerifiedBy
                              ? "Review & approve"
                              : "Edit draft"}
                          </Link>
                        ) : null}
                        <a
                          href={`/api/notices/${notice.id}/pdf`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-[var(--accent-chambers)] hover:underline"
                        >
                          <FilePdf size={14} weight="regular" />
                          PDF
                        </a>
                      </div>
                    </div>
                  </div>
                ),
              )}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-xs font-medium text-[var(--ink-secondary)]">
                    <th className="px-4 py-3">Notice type</th>
                    <th className="px-4 py-3">Tenant &amp; premises</th>
                    <th className="px-4 py-3">Served / expires</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Files</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {filteredNotices.map(
                    ({ notice, tenancy, tenant, unit, property }) => (
                      <tr
                        key={notice.id}
                        className="transition-colors hover:bg-[var(--surface-canvas)]/70"
                      >
                        <td className="px-4 py-3">
                          <p className="text-xs font-semibold text-[var(--ink-primary)]">
                            {formatNoticeType(notice.noticeType)}
                          </p>
                          {notice.counselVerifiedBy ? (
                            <p className="text-xs font-medium text-[var(--status-active-fg)]">
                              Approved by Counsel
                            </p>
                          ) : notice.noticeType !== "RENEWAL_DEMAND" &&
                            notice.status === "DRAFT" ? (
                            <p className="text-xs text-[var(--status-watch-fg)]">
                              Needs Counsel approval
                            </p>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          <Link
                            href={`/tenancies/${tenancy.id}?tab=notices`}
                            className="font-medium text-[var(--accent-chambers)] hover:underline"
                          >
                            {tenant.fullName}
                          </Link>
                          <p className="text-xs text-[var(--ink-secondary)]">
                            {unit.unitLabel}, {property.title}
                          </p>
                        </td>
                        <td className="px-4 py-3 tabular-nums text-xs text-[var(--ink-secondary)]">
                          <div>Served: {formatDisplayDate(notice.servedDate)}</div>
                          <div>Expires: {formatDisplayDate(notice.expiresDate)}</div>
                        </td>
                        <td className="px-4 py-3">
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
                            dot
                          >
                            {formatNoticeStatus(notice.status)}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-3">
                            <a
                              href={`/api/notices/${notice.id}/pdf`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-chambers)] hover:underline"
                            >
                              <FilePdf size={14} weight="regular" />
                              PDF
                            </a>
                            <Link
                              href={
                                notice.status === "DRAFT"
                                  ? `/tenancies/${tenancy.id}?tab=notices&review=${notice.id}`
                                  : `/tenancies/${tenancy.id}?tab=notices`
                              }
                              className="text-xs font-medium text-[var(--accent-chambers)] hover:underline"
                            >
                              {notice.status === "DRAFT"
                                ? canVerify &&
                                  notice.noticeType !== "RENEWAL_DEMAND" &&
                                  !notice.counselVerifiedBy
                                  ? "Review & approve"
                                  : "Edit draft"
                                : "Open file"}
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ),
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </PageReveal>
  );
}
