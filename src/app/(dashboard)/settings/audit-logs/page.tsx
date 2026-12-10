import { ClockCounterClockwise } from "@phosphor-icons/react/dist/ssr";
import { and, desc, eq, inArray } from "drizzle-orm";
import Link from "next/link";
import { SettingsNav } from "@/components/layout/settings-nav";
import { AccessDenied } from "@/components/ui/access-denied";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { withChamberContext } from "@/db";
import { auditLogs, users } from "@/db/schema";
import { formatDisplayDateTime } from "@/lib/dates";
import { formatAuditEvent, formatAuditTable } from "@/lib/labels";
import {
  canAccessAuditLogs,
  canAccessImport,
  canManageChamber,
  canManageTeam,
  hasPermission,
} from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";

const FINANCIAL_AUDIT_TABLES = ["ledger_entries", "remittances"];

export default async function AuditLogsPage({
  searchParams,
}: {
  searchParams: Promise<{ table?: string }>;
}) {
  const ctx = await requireChamberContext();
  if (!canAccessAuditLogs(ctx.permissions)) {
    return (
      <AccessDenied
        role={ctx.role}
        section="Activity history"
        backHref="/settings/account"
        backLabel="Back to my account"
      />
    );
  }
  const canReadAll = hasPermission(ctx.role, "audit:read_all", ctx.chamber.rolePermissions);

  const { table: tableFilter } = await searchParams;

  const logs = await withChamberContext(ctx.chamber.id, async (tx) => {
    const conditions = [eq(auditLogs.chamberId, ctx.chamber.id)];

    if (!canReadAll) {
      conditions.push(inArray(auditLogs.targetTable, FINANCIAL_AUDIT_TABLES));
    } else if (tableFilter && tableFilter !== "ALL") {
      conditions.push(eq(auditLogs.targetTable, tableFilter));
    }

    return tx
      .select({
        log: auditLogs,
        actorName: users.fullName,
        actorEmail: users.email,
      })
      .from(auditLogs)
      .leftJoin(users, eq(users.id, auditLogs.actorUserId))
      .where(and(...conditions))
      .orderBy(desc(auditLogs.createdAt))
      .limit(150);
  });

  const tableTabs = canReadAll
    ? [
        "ALL",
        "ledger_entries",
        "remittances",
        "statutory_notices",
        "documents",
        "tenancies",
        "chamber_memberships",
      ]
    : ["ALL", "ledger_entries", "remittances"];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="space-y-4">
        <SettingsNav
          active="audit"
          canManageChamber={canManageChamber(ctx.permissions)}
          canManageTeam={canManageTeam(ctx.permissions)}
          canImport={canAccessImport(ctx.permissions)}
          canReadAudit={true}
        />
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[28px]">
            Activity history
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Permanent log of every payment, reversal, legal notice, landlord
            payout, document view, and staff change in your chamber.
            {!canReadAll
              ? " Showing financial activity for your current access level."
              : ""}
          </p>
        </div>
      </div>

      <div className="no-scrollbar -mx-4 flex items-center gap-1.5 overflow-x-auto px-4 pb-0.5 sm:mx-0 sm:flex-wrap sm:px-0">
        {tableTabs.map((t) => {
          const active = (tableFilter || "ALL") === t;
          return (
            <Link
              key={t}
              href={
                t === "ALL"
                  ? "/settings/audit-logs"
                  : `/settings/audit-logs?table=${t}`
              }
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? "bg-[var(--accent-chambers)] text-white"
                  : "border border-[var(--border-hairline)] bg-[var(--surface-ledger)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
              }`}
            >
              {t === "ALL" ? "All activity" : formatAuditTable(t)}
            </Link>
          );
        })}
      </div>

      {logs.length === 0 ? (
        <EmptyState
          icon={<ClockCounterClockwise size={22} weight="regular" />}
          title="No activity recorded yet"
          description="Actions taken across your chamber workspace will appear here automatically."
        />
      ) : (
        <>
          {/* Mobile Grouped Inset List */}
          <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] md:hidden">
            {logs.map(({ log, actorName }) => (
              <div key={log.id} className="px-4 py-3.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium text-[var(--ink-primary)]">
                    {formatAuditEvent(
                      log.action,
                      log.targetTable,
                      log.metadata,
                    )}
                  </p>
                  <Badge tone="neutral">
                    {formatAuditTable(log.targetTable)}
                  </Badge>
                </div>
                <p className="mt-1.5 text-xs text-[var(--ink-secondary)]">
                  {actorName || "System"} —{" "}
                  <span className="tabular-nums">
                    {formatDisplayDateTime(log.createdAt)}
                  </span>
                </p>
              </div>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-xs font-medium text-[var(--ink-secondary)]">
                  <th className="px-4 py-3">Date &amp; time</th>
                  <th className="px-4 py-3">What happened</th>
                  <th className="px-4 py-3">Done by</th>
                  <th className="px-4 py-3">Section</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {logs.map(({ log, actorName, actorEmail }) => (
                  <tr
                    key={log.id}
                    className="transition-colors hover:bg-[var(--surface-canvas)]/70"
                  >
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums text-xs text-[var(--ink-secondary)]">
                      {formatDisplayDateTime(log.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-sm font-medium text-[var(--ink-primary)]">
                      {formatAuditEvent(
                        log.action,
                        log.targetTable,
                        log.metadata,
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-medium text-[var(--ink-primary)]">
                        {actorName || "System"}
                      </p>
                      {actorEmail ? (
                        <p className="text-xs text-[var(--ink-muted)]">
                          {actorEmail}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone="neutral">
                        {formatAuditTable(log.targetTable)}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
