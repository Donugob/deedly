import { Bank, FilePdf, Plus } from "@phosphor-icons/react/dist/ssr";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import Link from "next/link";
import { ActionLink } from "@/components/layout/nav-feedback";
import { AccessDenied } from "@/components/ui/access-denied";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageReveal } from "@/components/ui/motion";
import { withChamberContext } from "@/db";
import { clients, remittances } from "@/db/schema";
import { formatRemittanceStatus } from "@/lib/labels";
import { formatMinorUnits } from "@/lib/money";
import { canAccessRemittances, hasPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";

export default async function RemittancesPage() {
  const ctx = await requireChamberContext();
  if (!canAccessRemittances(ctx.permissions)) {
    return (
      <AccessDenied
        role={ctx.role}
        section="Landlord payouts"
        description="Landlord remittance statements and payouts are restricted to Principal Counsel and authorized finance staff."
      />
    );
  }
  const canPrepare = hasPermission(ctx.role, "remittance:prepare", ctx.chamber.rolePermissions);

  const { statementRows, clientBalances, allClients } = await withChamberContext(
    ctx.chamber.id,
    async (tx) => {
      const [stmts, balances, clientList] = await Promise.all([
        tx
          .select({
            remittance: remittances,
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
          .where(eq(remittances.chamberId, ctx.chamber.id))
          .orderBy(desc(remittances.createdAt))
          .limit(50),
        tx.execute<{
          client_id: string;
          client_name: string;
          currency: string;
          net_trust_balance_minor: string;
        }>(sql`
          SELECT
            b.client_id,
            c.full_name AS client_name,
            b.currency,
            b.net_trust_balance_minor::text
          FROM v_client_trust_balances b
          JOIN clients c
            ON c.id = b.client_id AND c.chamber_id = b.chamber_id
          WHERE b.chamber_id = ${ctx.chamber.id}::uuid
            AND c.archived_at IS NULL
            AND b.net_trust_balance_minor <> 0
          ORDER BY b.net_trust_balance_minor DESC
        `),
        tx
          .select({ id: clients.id })
          .from(clients)
          .where(
            and(eq(clients.chamberId, ctx.chamber.id), isNull(clients.archivedAt)),
          )
          .limit(1),
      ]);

      return {
        statementRows: stmts,
        clientBalances: balances,
        allClients: clientList,
      };
    },
  );

  return (
    <PageReveal className="space-y-6">
      <div className="flex flex-col justify-between gap-3 border-b border-[var(--border-hairline)] pb-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)] sm:text-[26px]">
            Payouts
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Client remittance statements — reconcile rent collected, management
            fees, and approved property expenses before paying each landlord.
          </p>
        </div>
        {canPrepare && allClients.length > 0 ? (
          <ActionLink href="/remittances/new" variant="primary" size="md">
            <Plus size={15} weight="bold" />
            New remittance batch
          </ActionLink>
        ) : null}
      </div>

      {/* Outstanding Landlord Trust Balances */}
      <section className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
        <div className="border-b border-[var(--border-hairline)] px-5 py-4">
          <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
            Unsettled client trust balances ({clientBalances.length})
          </h2>
          <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
            Computed strictly from landlord funds (caution deposits and service
            charges remain ring-fenced).
          </p>
        </div>
        {clientBalances.length === 0 ? (
          <p className="px-5 py-5 text-sm text-[var(--ink-secondary)]">
            All client trust balances are currently settled to zero.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]">
            {clientBalances.map((row) => {
              const bal = BigInt(row.net_trust_balance_minor);
              return (
                <div
                  key={`${row.client_id}-${row.currency}`}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                >
                  <div>
                    <Link
                      href={`/clients/${row.client_id}`}
                      className="text-sm font-medium text-[var(--ink-primary)] hover:text-[var(--accent-chambers)] hover:underline"
                    >
                      {row.client_name}
                    </Link>
                    <p className="text-xs text-[var(--ink-secondary)]">
                      {bal < 0n
                        ? "Expense deficit carried forward"
                        : "Ready for remittance settlement"}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <span
                      className={`text-sm font-semibold tabular-nums ${
                        bal < 0n
                          ? "text-[var(--status-overdue-fg)]"
                          : "text-[var(--status-active-fg)]"
                      }`}
                    >
                      {formatMinorUnits(bal, row.currency.trim())}
                    </span>
                    {canPrepare && bal > 0n ? (
                      <Link
                        href={`/remittances/new?clientId=${row.client_id}&currency=${row.currency.trim()}`}
                        className="text-xs font-semibold text-[var(--accent-chambers)] hover:underline"
                      >
                        Prepare statement
                      </Link>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Remittance Statements History */}
      <section className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
        <div className="border-b border-[var(--border-hairline)] px-5 py-4">
          <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
            Remittance statements ({statementRows.length})
          </h2>
        </div>
        {statementRows.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<Bank size={22} weight="regular" />}
              title="No remittance statements drafted yet"
              description="Prepare a remittance statement to bundle rent receipts, commission deductions, and approved expenses for a landlord payout."
            />
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="divide-y divide-[var(--border-hairline)] md:hidden">
              {statementRows.map(({ remittance, clientName }) => {
                const currency = remittance.currency.trim();
                return (
                  <div key={remittance.id} className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <Link
                          href={`/remittances/${remittance.id}`}
                          className="font-mono text-sm font-semibold text-[var(--accent-chambers)] hover:underline"
                        >
                          {remittance.statementNumber}
                        </Link>
                        <p className="text-xs text-[var(--ink-secondary)]">
                          {clientName}
                        </p>
                      </div>
                      <Badge
                        tone={
                          remittance.status === "PAID"
                            ? "active"
                            : remittance.status === "APPROVED"
                              ? "immediate"
                              : remittance.status === "VOIDED"
                                ? "overdue"
                                : "watch"
                        }
                        dot
                      >
                        {formatRemittanceStatus(remittance.status)}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between border-t border-[var(--border-hairline)] pt-2 text-xs">
                      <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
                        Net:{" "}
                        {formatMinorUnits(remittance.netPayoutMinor, currency)}
                      </span>
                      <a
                        href={`/api/remittances/${remittance.id}/pdf`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[var(--accent-chambers)]"
                      >
                        <FilePdf size={14} weight="regular" />
                        Statement PDF
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-xs font-medium text-[var(--ink-secondary)]">
                    <th className="px-4 py-3">Statement #</th>
                    <th className="px-4 py-3">Client</th>
                    <th className="px-4 py-3 text-right">Gross</th>
                    <th className="px-4 py-3 text-right">Deductions</th>
                    <th className="px-4 py-3 text-right">Net payout</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {statementRows.map(({ remittance, clientName }) => {
                    const currency = remittance.currency.trim();
                    return (
                      <tr
                        key={remittance.id}
                        className="transition-colors hover:bg-[var(--surface-canvas)]/70"
                      >
                        <td className="px-4 py-3.5 font-mono text-xs font-semibold text-[var(--accent-chambers)]">
                          <Link
                            href={`/remittances/${remittance.id}`}
                            className="hover:underline"
                          >
                            {remittance.statementNumber}
                          </Link>
                        </td>
                        <td className="px-4 py-3.5 text-[var(--ink-primary)]">
                          {clientName}
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums">
                          {formatMinorUnits(
                            remittance.grossCollectedMinor,
                            currency,
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums text-[var(--status-overdue-fg)]">
                          -
                          {formatMinorUnits(
                            remittance.totalDeductionsMinor,
                            currency,
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums font-semibold">
                          {formatMinorUnits(remittance.netPayoutMinor, currency)}
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge
                            tone={
                              remittance.status === "PAID"
                                ? "active"
                                : remittance.status === "APPROVED"
                                  ? "immediate"
                                  : remittance.status === "VOIDED"
                                    ? "overdue"
                                    : "watch"
                            }
                            dot
                          >
                            {formatRemittanceStatus(remittance.status)}
                          </Badge>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="flex items-center justify-end gap-3">
                            <a
                              href={`/api/remittances/${remittance.id}/pdf`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-chambers)] hover:underline"
                            >
                              <FilePdf size={14} weight="regular" />
                              PDF
                            </a>
                            <Link
                              href={`/remittances/${remittance.id}`}
                              className="text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                            >
                              Open
                            </Link>
                          </div>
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
    </PageReveal>
  );
}
