import { and, desc, eq, inArray } from "drizzle-orm";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { withChamberContext } from "@/db";
import { auditLogs, users } from "@/db/schema";
import { assertPermission, hasPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";

const FINANCIAL_AUDIT_TABLES = ["ledger_entries", "remittances"];

export default async function AuditLogsPage({
  searchParams,
}: {
  searchParams: Promise<{ table?: string }>;
}) {
  const ctx = await requireChamberContext();
  const canReadAll = hasPermission(ctx.role, "audit:read_all");
  if (!canReadAll) {
    assertPermission(ctx.role, "audit:read_financial");
  }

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
      <div className="border-b border-[var(--border-hairline)] pb-4">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <Link
            href="/settings"
            className="text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          >
            Chamber profile
          </Link>
          <Link
            href="/settings/team"
            className="text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          >
            Team &amp; roles
          </Link>
          <span className="font-semibold text-[var(--accent-chambers)]">
            Audit logs
          </span>
        </div>
        <h1 className="mt-2 font-display text-2xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)] sm:text-[26px]">
          Immutable audit trail
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
          Append-only record of fiduciary payments, reversals, statutory notices,
          remittance approvals, private document downloads, and RBAC changes.
          {!canReadAll
            ? " Scoped to financial records for your Accountant role."
            : ""}
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5">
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
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                active
                  ? "bg-[var(--accent-chambers)] text-white"
                  : "border border-[var(--border-hairline)] bg-[var(--surface-ledger)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              {t === "ALL" ? "All events" : t.replaceAll("_", " ")}
            </Link>
          );
        })}
      </div>

      {logs.length === 0 ? (
        <EmptyState
          title="No audit events recorded"
          description="Actions taken across your chamber workspace will be logged permanently here."
        />
      ) : (
        <div className="overflow-x-auto rounded-md border border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] font-medium text-[var(--ink-secondary)]">
                <th className="px-4 py-2.5">Timestamp (UTC)</th>
                <th className="px-4 py-2.5">Action</th>
                <th className="px-4 py-2.5">Actor</th>
                <th className="px-4 py-2.5">Table</th>
                <th className="px-4 py-2.5">Metadata</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {logs.map(({ log, actorName, actorEmail }) => (
                <tr key={log.id}>
                  <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-[var(--ink-secondary)]">
                    {log.createdAt.toISOString().replace("T", " ").slice(0, 19)}
                  </td>
                  <td className="px-4 py-2.5 font-semibold text-[var(--ink-primary)]">
                    {log.action}
                  </td>
                  <td className="px-4 py-2.5">
                    <p className="font-medium text-[var(--ink-primary)]">
                      {actorName || "System"}
                    </p>
                    {actorEmail ? (
                      <p className="text-[11px] text-[var(--ink-muted)]">
                        {actorEmail}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-4 py-2.5">
                    <Badge tone="neutral">{log.targetTable}</Badge>
                  </td>
                  <td className="max-w-xs truncate px-4 py-2.5 font-mono text-[11px] text-[var(--ink-secondary)]">
                    {JSON.stringify(log.metadata)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
