import { and, desc, eq, isNull, sql } from "drizzle-orm";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { withChamberContext } from "@/db";
import { clients, remittances } from "@/db/schema";
import { formatMinorUnits } from "@/lib/money";
import { hasPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";

export default async function RemittancesPage() {
  const ctx = await requireChamberContext();
  const canPrepare = hasPermission(ctx.role, "remittance:prepare");

  const { statementRows, clientBalances } = await withChamberContext(
    ctx.chamber.id,
    async (tx) => {
      const [stmts, balances] = await Promise.all([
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
      ]);

      return { statementRows: stmts, clientBalances: balances };
    },
  );

  // Also list non-archived clients so users can always initiate a remittance
  const allClients = await withChamberContext(ctx.chamber.id, (tx) =>
    tx
      .select({ id: clients.id, fullName: clients.fullName })
      .from(clients)
      .where(
        and(eq(clients.chamberId, ctx.chamber.id), isNull(clients.archivedAt)),
      ),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 border-b border-[var(--border-hairline)] pb-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--ink-primary)]">
            Client remittances
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Reconcile gross collections, management fees, and authorized property
            expenses into auditable client settlement statements.
          </p>
        </div>
        {canPrepare && allClients.length > 0 ? (
          <Link
            href="/remittances/new"
            className="inline-flex h-9 items-center rounded-md bg-[var(--accent-chambers)] px-3.5 text-sm font-medium text-white hover:bg-[var(--accent-chambers-hover)]"
          >
            New remittance batch
          </Link>
        ) : null}
      </div>

      {/* Outstanding Landlord Trust Balances */}
      <section className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
        <div className="border-b border-[var(--border-hairline)] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
            Unsettled client trust balances ({clientBalances.length})
          </h2>
          <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
            Computed strictly from the LANDLORD_TRUST bucket (caution deposits
            and service charges are isolated).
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
                        className="text-xs font-medium text-[var(--accent-chambers)] hover:underline"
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
      <section className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
        <div className="border-b border-[var(--border-hairline)] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
            Remittance statements ({statementRows.length})
          </h2>
        </div>
        {statementRows.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title="No remittance statements drafted yet"
              description="Prepare a remittance statement to group rent receipts, commission deductions, and approved expenses for a landlord payout."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-xs font-medium text-[var(--ink-secondary)]">
                  <th className="px-4 py-2.5">Statement #</th>
                  <th className="px-4 py-2.5">Client</th>
                  <th className="px-4 py-2.5 text-right">Gross</th>
                  <th className="px-4 py-2.5 text-right">Deductions</th>
                  <th className="px-4 py-2.5 text-right">Net payout</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {statementRows.map(({ remittance, clientName }) => {
                  const currency = remittance.currency.trim();
                  return (
                    <tr key={remittance.id}>
                      <td className="px-4 py-2.5 tabular-nums font-medium text-[var(--accent-chambers)]">
                        <Link
                          href={`/remittances/${remittance.id}`}
                          className="hover:underline"
                        >
                          {remittance.statementNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-2.5 text-[var(--ink-primary)]">
                        {clientName}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {formatMinorUnits(remittance.grossCollectedMinor, currency)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-[var(--status-overdue-fg)]">
                        -{formatMinorUnits(remittance.totalDeductionsMinor, currency)}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums font-semibold">
                        {formatMinorUnits(remittance.netPayoutMinor, currency)}
                      </td>
                      <td className="px-4 py-2.5">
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
                        >
                          {remittance.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="flex items-center justify-end gap-3">
                          <a
                            href={`/api/remittances/${remittance.id}/pdf`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-medium text-[var(--accent-chambers)] hover:underline"
                          >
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
        )}
      </section>
    </div>
  );
}
