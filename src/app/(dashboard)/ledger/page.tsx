import { FilePdf, Receipt } from "@phosphor-icons/react/dist/ssr";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { CollapsibleSection, PageReveal } from "@/components/ui/motion";
import { withChamberContext } from "@/db";
import { clients, ledgerEntries, properties } from "@/db/schema";
import { todayIsoUtc } from "@/lib/dates";
import { formatMinorUnits } from "@/lib/money";
import { hasPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { LogExpenseForm } from "@/modules/ledger/log-expense-form";
import { VoidEntryButton } from "@/modules/ledger/void-entry-button";

const BUCKETS = [
  { key: "ALL", label: "All buckets" },
  { key: "LANDLORD_TRUST", label: "Landlord trust" },
  { key: "CHAMBER_REVENUE", label: "Chamber revenue" },
  { key: "SERVICE_CHARGE", label: "Service charge" },
  { key: "CAUTION_DEPOSIT", label: "Caution deposit" },
] as const;

export default async function LedgerPage({
  searchParams,
}: {
  searchParams: Promise<{ bucket?: string }>;
}) {
  const { bucket } = await searchParams;
  const activeBucket =
    BUCKETS.find((b) => b.key === bucket)?.key ?? "ALL";

  const ctx = await requireChamberContext();
  const canVoid = hasPermission(ctx.role, "ledger:void");
  const canLogExpense = hasPermission(ctx.role, "expense:log");

  const { rows, propertyOptions } = await withChamberContext(
    ctx.chamber.id,
    async (tx) => {
      const whereClause =
        activeBucket === "ALL"
          ? eq(ledgerEntries.chamberId, ctx.chamber.id)
          : and(
              eq(ledgerEntries.chamberId, ctx.chamber.id),
              eq(ledgerEntries.fundBucket, activeBucket),
            );

      const [entryRows, propRows] = await Promise.all([
        tx
          .select({
            entry: ledgerEntries,
            clientName: clients.fullName,
            propertyTitle: properties.title,
          })
          .from(ledgerEntries)
          .innerJoin(
            clients,
            and(
              eq(clients.id, ledgerEntries.clientId),
              eq(clients.chamberId, ledgerEntries.chamberId),
            ),
          )
          .innerJoin(
            properties,
            and(
              eq(properties.id, ledgerEntries.propertyId),
              eq(properties.chamberId, ledgerEntries.chamberId),
            ),
          )
          .where(whereClause)
          .orderBy(desc(ledgerEntries.createdAt))
          .limit(100),
        tx
          .select({
            id: properties.id,
            title: properties.title,
            clientName: clients.fullName,
          })
          .from(properties)
          .innerJoin(
            clients,
            and(
              eq(clients.id, properties.clientId),
              eq(clients.chamberId, properties.chamberId),
            ),
          )
          .where(
            and(
              eq(properties.chamberId, ctx.chamber.id),
              isNull(properties.archivedAt),
            ),
          )
          .orderBy(asc(properties.title)),
      ]);

      return { rows: entryRows, propertyOptions: propRows };
    },
  );

  const reversedIds = new Set(
    rows
      .map((r) => r.entry.reversalOfEntryId)
      .filter((id): id is string => Boolean(id)),
  );

  return (
    <PageReveal className="space-y-6">
      <div className="border-b border-[var(--border-hairline)] pb-4">
        <h1 className="font-display text-2xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)] sm:text-[26px]">
          Fiduciary trust ledger
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
          Append-only ledger isolated by fund bucket. Corrections are recorded
          exclusively via reversal entries.
        </p>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {BUCKETS.map((b) => (
            <Link
              key={b.key}
              href={b.key === "ALL" ? "/ledger" : `/ledger?bucket=${b.key}`}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                activeBucket === b.key
                  ? "bg-[var(--accent-chambers)] text-white"
                  : "border border-[var(--border-hairline)] bg-[var(--surface-ledger)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              {b.label}
            </Link>
          ))}
        </div>
      </div>

      {canLogExpense && propertyOptions.length > 0 ? (
        <CollapsibleSection
          title="Record property expense deduction"
          description="Deduct a landlord-authorized maintenance or repair bill from the Landlord Trust bucket."
          badge="Landlord trust debit"
        >
          <LogExpenseForm
            properties={propertyOptions}
            defaultCurrency={ctx.chamber.defaultCurrency.trim()}
            todayIso={todayIsoUtc()}
          />
        </CollapsibleSection>
      ) : null}

      {rows.length === 0 ? (
        <EmptyState
          icon={<Receipt size={22} weight="regular" />}
          title="No ledger entries yet"
          description="Log a rent payment from any active tenancy to generate serialized receipts and trust accounting entries."
          actionLabel="View tenancies"
          actionHref="/tenancies"
        />
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {rows.map(({ entry, clientName, propertyTitle }) => {
              const isReversed = reversedIds.has(entry.id);
              const isReversal = entry.entryType === "VOID_REVERSAL";
              return (
                <div
                  key={entry.id}
                  className={`rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-4 shadow-[var(--shadow-card)] ${
                    isReversed ? "opacity-60" : ""
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-[var(--ink-primary)]">
                          {entry.entryType.replaceAll("_", " ")}
                        </span>
                        {entry.receiptNumber ? (
                          <span className="font-mono text-[11px] text-[var(--accent-chambers)]">
                            {entry.receiptNumber}
                          </span>
                        ) : null}
                        {isReversed ? <Badge tone="overdue">Voided</Badge> : null}
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                        {clientName} · {propertyTitle}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
                        {entry.description}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-sm font-semibold tabular-nums ${
                        entry.direction === "CREDIT"
                          ? "text-[var(--status-active-fg)]"
                          : "text-[var(--status-overdue-fg)]"
                      }`}
                    >
                      {entry.direction === "CREDIT" ? "+" : "-"}
                      {formatMinorUnits(entry.amountMinor, entry.currency)}
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2.5 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums text-[var(--ink-muted)]">
                        {entry.transactionDate}
                      </span>
                      <Badge tone="neutral">
                        {entry.fundBucket.replaceAll("_", " ")}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-3">
                      {entry.entryType === "RENT_PAYMENT" && !isReversed ? (
                        <a
                          href={`/api/receipts/${entry.id}/pdf`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-[var(--accent-chambers)]"
                        >
                          <FilePdf size={14} weight="regular" />
                          PDF
                        </a>
                      ) : null}
                      {canVoid && !isReversed && !isReversal ? (
                        <VoidEntryButton
                          transactionGroupId={entry.transactionGroupId}
                        />
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Ledger Table */}
          <div className="hidden overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] shadow-[var(--shadow-card)] md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-xs font-medium text-[var(--ink-secondary)]">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Entry &amp; client</th>
                  <th className="px-4 py-3">Bucket</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Receipt / void</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {rows.map(({ entry, clientName, propertyTitle }) => {
                  const isReversed = reversedIds.has(entry.id);
                  const isReversal = entry.entryType === "VOID_REVERSAL";
                  return (
                    <tr
                      key={entry.id}
                      className={`transition-colors hover:bg-[var(--surface-canvas)]/70 ${
                        isReversed ? "opacity-55" : ""
                      }`}
                    >
                      <td className="px-4 py-3.5 tabular-nums text-xs text-[var(--ink-secondary)]">
                        {entry.transactionDate}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-[var(--ink-primary)]">
                            {entry.entryType.replaceAll("_", " ")}
                          </span>
                          {entry.receiptNumber ? (
                            <span className="font-mono text-[11px] text-[var(--accent-chambers)]">
                              {entry.receiptNumber}
                            </span>
                          ) : null}
                          {isReversed ? (
                            <Badge tone="overdue">Voided</Badge>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                          {clientName} — {propertyTitle}
                        </p>
                        <p className="text-[11px] text-[var(--ink-muted)]">
                          {entry.description}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge tone="neutral">
                          {entry.fundBucket.replaceAll("_", " ")}
                        </Badge>
                      </td>
                      <td
                        className={`px-4 py-3.5 text-right tabular-nums font-semibold ${
                          entry.direction === "CREDIT"
                            ? "text-[var(--status-active-fg)]"
                            : "text-[var(--status-overdue-fg)]"
                        }`}
                      >
                        {entry.direction === "CREDIT" ? "+" : "-"}
                        {formatMinorUnits(entry.amountMinor, entry.currency)}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="flex flex-col items-end gap-1.5">
                          {entry.entryType === "RENT_PAYMENT" && !isReversed ? (
                            <a
                              href={`/api/receipts/${entry.id}/pdf`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-chambers)] hover:underline"
                            >
                              <FilePdf size={14} weight="regular" />
                              Download PDF
                            </a>
                          ) : null}
                          {canVoid && !isReversed && !isReversal ? (
                            <VoidEntryButton
                              transactionGroupId={entry.transactionGroupId}
                            />
                          ) : null}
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
    </PageReveal>
  );
}
