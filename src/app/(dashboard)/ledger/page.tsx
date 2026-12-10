import { DownloadSimple, FilePdf, Receipt } from "@phosphor-icons/react/dist/ssr";
import { and, asc, count, desc, eq, gte, isNull, lte, sql, type SQL } from "drizzle-orm";
import Link from "next/link";
import { TenancyActionPickerButton } from "@/components/layout/quick-action-menu";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { withChamberContext } from "@/db";
import { clients, ledgerEntries, properties } from "@/db/schema";
import { formatDisplayDate, todayIsoUtc } from "@/lib/dates";
import { formatEntryType, formatFundBucket } from "@/lib/labels";
import { formatMinorUnits } from "@/lib/money";
import { canExportLedger, hasPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { RecordExpenseSheetButton } from "@/modules/ledger/record-expense-sheet";
import { VoidEntryButton } from "@/modules/ledger/void-entry-button";

const PAGE_SIZE = 50;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const BUCKETS = [
  { key: "ALL", label: "All entries" },
  { key: "LANDLORD_TRUST", label: "Landlord funds" },
  { key: "CHAMBER_REVENUE", label: "Chamber fees" },
  { key: "SERVICE_CHARGE", label: "Service charge" },
  { key: "CAUTION_DEPOSIT", label: "Caution deposit" },
] as const;

export default async function LedgerPage({
  searchParams,
}: {
  searchParams: Promise<{
    bucket?: string;
    propertyId?: string;
    clientId?: string;
    from?: string;
    to?: string;
    page?: string;
    action?: string;
  }>;
}) {
  const {
    bucket,
    propertyId: requestedPropertyId,
    clientId: requestedClientId,
    from: requestedFrom,
    to: requestedTo,
    page: requestedPage,
    action,
  } = await searchParams;
  const activeBucket =
    BUCKETS.find((b) => b.key === bucket)?.key ?? "ALL";
  const fromDate = requestedFrom && ISO_DATE_RE.test(requestedFrom) ? requestedFrom : "";
  const toDate = requestedTo && ISO_DATE_RE.test(requestedTo) ? requestedTo : "";
  const activeClientId =
    requestedClientId && UUID_RE.test(requestedClientId) ? requestedClientId : "";
  const page = Math.max(1, Number.parseInt(requestedPage || "1", 10) || 1);
  const offset = (page - 1) * PAGE_SIZE;

  const ctx = await requireChamberContext();
  const canLogPayment = hasPermission(ctx.role, "payment:log", ctx.chamber.rolePermissions);
  const canVoid = hasPermission(ctx.role, "ledger:void", ctx.chamber.rolePermissions);
  const canLogExpense = hasPermission(ctx.role, "expense:log", ctx.chamber.rolePermissions);
  const canExport = canExportLedger(ctx.permissions);

  const {
    rows,
    totalCount,
    summaryTotals,
    propertyOptions,
    clientOptions,
  } = await withChamberContext(
    ctx.chamber.id,
    async (tx) => {
      const conditions: SQL[] = [eq(ledgerEntries.chamberId, ctx.chamber.id)];
      if (activeBucket !== "ALL") {
        conditions.push(eq(ledgerEntries.fundBucket, activeBucket));
      }
      if (fromDate) {
        conditions.push(gte(ledgerEntries.transactionDate, fromDate));
      }
      if (toDate) {
        conditions.push(lte(ledgerEntries.transactionDate, toDate));
      }
      if (activeClientId) {
        conditions.push(eq(ledgerEntries.clientId, activeClientId));
      }

      const whereClause = and(...conditions);

      const [entryRows, [countRow], aggRows, propRows, clientRows] =
        await Promise.all([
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
            .orderBy(desc(ledgerEntries.transactionDate), desc(ledgerEntries.createdAt))
            .limit(PAGE_SIZE)
            .offset(offset),
          tx.select({ total: count() }).from(ledgerEntries).where(whereClause),
          tx.execute<{
            rent_collected: string;
            chamber_revenue: string;
            expenses_paid: string;
            remittances_paid: string;
            service_charge_net: string;
            caution_held: string;
          }>(sql`
            SELECT
              COALESCE(SUM(CASE WHEN le.entry_type = 'RENT_PAYMENT' AND le.direction = 'CREDIT' THEN le.amount_minor ELSE 0 END), 0)::text AS rent_collected,
              COALESCE(SUM(CASE WHEN le.fund_bucket = 'CHAMBER_REVENUE' AND le.direction = 'CREDIT' THEN le.amount_minor WHEN le.fund_bucket = 'CHAMBER_REVENUE' AND le.direction = 'DEBIT' THEN -le.amount_minor ELSE 0 END), 0)::text AS chamber_revenue,
              COALESCE(SUM(CASE WHEN le.entry_type = 'PROPERTY_EXPENSE' AND le.direction = 'DEBIT' THEN le.amount_minor ELSE 0 END), 0)::text AS expenses_paid,
              COALESCE(SUM(CASE WHEN le.entry_type = 'CLIENT_REMITTANCE' AND le.direction = 'DEBIT' THEN le.amount_minor ELSE 0 END), 0)::text AS remittances_paid,
              COALESCE(SUM(CASE WHEN le.fund_bucket = 'SERVICE_CHARGE' AND le.direction = 'CREDIT' THEN le.amount_minor WHEN le.fund_bucket = 'SERVICE_CHARGE' AND le.direction = 'DEBIT' THEN -le.amount_minor ELSE 0 END), 0)::text AS service_charge_net,
              COALESCE(SUM(CASE WHEN le.fund_bucket = 'CAUTION_DEPOSIT' AND le.direction = 'CREDIT' THEN le.amount_minor WHEN le.fund_bucket = 'CAUTION_DEPOSIT' AND le.direction = 'DEBIT' THEN -le.amount_minor ELSE 0 END), 0)::text AS caution_held
            FROM ledger_entries le
            WHERE le.chamber_id = ${ctx.chamber.id}::uuid
              AND le.currency = ${ctx.chamber.defaultCurrency.trim()}
              AND le.entry_type != 'VOID_REVERSAL'
              AND NOT EXISTS (
                SELECT 1 FROM ledger_entries rev
                WHERE rev.chamber_id = le.chamber_id
                  AND rev.reversal_of_entry_id = le.id
              )
              ${fromDate ? sql`AND le.transaction_date >= ${fromDate}::date` : sql``}
              ${toDate ? sql`AND le.transaction_date <= ${toDate}::date` : sql``}
              ${activeClientId ? sql`AND le.client_id = ${activeClientId}::uuid` : sql``}
          `),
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
          tx
            .select({ id: clients.id, fullName: clients.fullName })
            .from(clients)
            .where(
              and(eq(clients.chamberId, ctx.chamber.id), isNull(clients.archivedAt)),
            )
            .orderBy(asc(clients.fullName)),
        ]);

      const agg = aggRows[0];
      return {
        rows: entryRows,
        totalCount: countRow?.total ?? 0,
        summaryTotals: {
          rentCollected: BigInt(agg?.rent_collected ?? "0"),
          chamberRevenue: BigInt(agg?.chamber_revenue ?? "0"),
          expensesPaid: BigInt(agg?.expenses_paid ?? "0"),
          remittancesPaid: BigInt(agg?.remittances_paid ?? "0"),
          serviceChargeNet: BigInt(agg?.service_charge_net ?? "0"),
          cautionHeld: BigInt(agg?.caution_held ?? "0"),
        },
        propertyOptions: propRows,
        clientOptions: clientRows,
      };
    },
  );

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const primaryCurrency = ctx.chamber.defaultCurrency.trim();

  function buildLedgerHref(overrides: {
    bucket?: string;
    page?: number;
  }): string {
    const params = new URLSearchParams();
    const nextBucket = overrides.bucket ?? activeBucket;
    if (nextBucket && nextBucket !== "ALL") params.set("bucket", nextBucket);
    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);
    if (activeClientId) params.set("clientId", activeClientId);
    const nextPage = overrides.page ?? 1;
    if (nextPage > 1) params.set("page", String(nextPage));
    const qs = params.toString();
    return qs ? `/ledger?${qs}` : "/ledger";
  }

  const exportParams = new URLSearchParams();
  if (activeBucket !== "ALL") exportParams.set("bucket", activeBucket);
  if (fromDate) exportParams.set("from", fromDate);
  if (toDate) exportParams.set("to", toDate);
  if (activeClientId) exportParams.set("clientId", activeClientId);
  const exportHref = exportParams.toString()
    ? `/api/ledger/export?${exportParams.toString()}`
    : "/api/ledger/export";

  const reversedIds = new Set(
    rows
      .map((r) => r.entry.reversalOfEntryId)
      .filter((id): id is string => Boolean(id)),
  );

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border-hairline)] pb-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[28px]">
              Payments
            </h1>
            <p className="mt-1 text-sm text-[var(--ink-secondary)]">
              Every rent payment, management fee, property expense, and landlord
              payout — kept separate and auditable.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canExport ? (
              <a
                href={exportHref}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-ledger)] px-3 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
              >
                <DownloadSimple size={15} weight="regular" />
                <span>Export CSV</span>
              </a>
            ) : null}
            {canLogExpense && propertyOptions.length > 0 ? (
              <RecordExpenseSheetButton
                properties={propertyOptions}
                defaultPropertyId={
                  propertyOptions.some((p) => p.id === requestedPropertyId)
                    ? requestedPropertyId
                    : undefined
                }
                defaultCurrency={ctx.chamber.defaultCurrency.trim()}
                todayIso={todayIsoUtc()}
                defaultOpen={
                  action === "expense" || Boolean(requestedPropertyId)
                }
              />
            ) : null}
            {canLogPayment ? (
              <TenancyActionPickerButton
                mode="payment"
                label="Log rent payment"
              />
            ) : null}
          </div>
        </div>

        <div className="no-scrollbar -mx-4 mt-4 flex items-center gap-1.5 overflow-x-auto px-4 pb-0.5 sm:mx-0 sm:flex-wrap sm:px-0">
          {BUCKETS.map((b) => (
            <Link
              key={b.key}
              href={buildLedgerHref({ bucket: b.key, page: 1 })}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                activeBucket === b.key
                  ? "bg-[var(--accent-chambers)] text-white"
                  : "border border-[var(--border-hairline)] bg-[var(--surface-ledger)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
              }`}
            >
              {b.label}
            </Link>
          ))}
        </div>

        {/* Date Range & Landlord Filter Bar */}
        <form
          method="get"
          action="/ledger"
          className="mt-4 grid grid-cols-1 gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-3 sm:grid-cols-4 sm:items-end"
        >
          {activeBucket !== "ALL" ? (
            <input type="hidden" name="bucket" value={activeBucket} />
          ) : null}
          <div>
            <label
              htmlFor="ledger-from"
              className="mb-1 block text-xs font-medium text-[var(--ink-muted)]"
            >
              From date
            </label>
            <input
              id="ledger-from"
              name="from"
              type="date"
              defaultValue={fromDate}
              className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-2.5 text-base tabular-nums text-[var(--ink-primary)] md:text-xs"
            />
          </div>
          <div>
            <label
              htmlFor="ledger-to"
              className="mb-1 block text-xs font-medium text-[var(--ink-muted)]"
            >
              To date
            </label>
            <input
              id="ledger-to"
              name="to"
              type="date"
              defaultValue={toDate}
              className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-2.5 text-base tabular-nums text-[var(--ink-primary)] md:text-xs"
            />
          </div>
          <div>
            <label
              htmlFor="ledger-client"
              className="mb-1 block text-xs font-medium text-[var(--ink-muted)]"
            >
              Landlord
            </label>
            <select
              id="ledger-client"
              name="clientId"
              defaultValue={activeClientId}
              className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-2.5 text-base text-[var(--ink-primary)] md:text-xs"
            >
              <option value="">All landlords</option>
              {clientOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="inline-flex h-9 flex-1 cursor-pointer items-center justify-center rounded-lg bg-[var(--accent-chambers)] px-3 text-xs font-medium text-white transition-colors hover:bg-[var(--accent-chambers-hover)]"
            >
              Apply filters
            </button>
            {fromDate || toDate || activeClientId ? (
              <Link
                href={activeBucket === "ALL" ? "/ledger" : `/ledger?bucket=${activeBucket}`}
                className="inline-flex h-9 items-center rounded-lg border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              >
                Reset
              </Link>
            ) : null}
          </div>
        </form>
      </div>

      {/* Financial Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          {
            label: "Rent collected",
            value: formatMinorUnits(summaryTotals.rentCollected, primaryCurrency),
          },
          {
            label: "Chamber fees",
            value: formatMinorUnits(summaryTotals.chamberRevenue, primaryCurrency),
          },
          {
            label: "Expenses paid",
            value: formatMinorUnits(summaryTotals.expensesPaid, primaryCurrency),
          },
          {
            label: "Landlord payouts",
            value: formatMinorUnits(summaryTotals.remittancesPaid, primaryCurrency),
          },
          {
            label: "Service charge net",
            value: formatMinorUnits(summaryTotals.serviceChargeNet, primaryCurrency),
          },
          {
            label: "Caution held",
            value: formatMinorUnits(summaryTotals.cautionHeld, primaryCurrency),
          },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] px-3.5 py-3"
          >
            <p className="text-xs text-[var(--ink-muted)]">{item.label}</p>
            <p className="mt-1 truncate text-sm font-semibold tabular-nums text-[var(--ink-primary)]">
              {item.value}
            </p>
          </div>
        ))}
      </div>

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
          {/* Mobile Grouped Inset List */}
          <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] md:hidden">
            {rows.map(({ entry, clientName, propertyTitle }) => {
              const isReversed = reversedIds.has(entry.id);
              const isReversal = entry.entryType === "VOID_REVERSAL";
              return (
                <div
                  key={entry.id}
                  className={`px-4 py-3.5 ${isReversed ? "opacity-60" : ""}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-[var(--ink-primary)]">
                          {formatEntryType(entry.entryType)}
                        </span>
                        {entry.receiptNumber ? (
                          <span className="font-mono text-xs text-[var(--accent-chambers)]">
                            {entry.receiptNumber}
                          </span>
                        ) : null}
                        {isReversed ? <Badge tone="overdue">Cancelled</Badge> : null}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[var(--ink-secondary)]">
                        {clientName} — {propertyTitle}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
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
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums text-[var(--ink-muted)]">
                        {formatDisplayDate(entry.transactionDate)}
                      </span>
                      <Badge tone="neutral">
                        {formatFundBucket(entry.fundBucket)}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-3">
                      {(entry.entryType === "RENT_PAYMENT" ||
                        entry.entryType === "SERVICE_CHARGE_PAYMENT") &&
                      !isReversed ? (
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
          <div className="hidden overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-xs font-medium text-[var(--ink-secondary)]">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Entry &amp; landlord</th>
                  <th className="px-4 py-3">Account</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Receipt / reverse</th>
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
                        {formatDisplayDate(entry.transactionDate)}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-[var(--ink-primary)]">
                            {formatEntryType(entry.entryType)}
                          </span>
                          {entry.receiptNumber ? (
                            <span className="font-mono text-xs text-[var(--accent-chambers)]">
                              {entry.receiptNumber}
                            </span>
                          ) : null}
                          {isReversed ? (
                            <Badge tone="overdue">Cancelled</Badge>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                          {clientName} — {propertyTitle}
                        </p>
                        <p className="text-xs text-[var(--ink-muted)]">
                          {entry.description}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge tone="neutral">
                          {formatFundBucket(entry.fundBucket)}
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
                          {(entry.entryType === "RENT_PAYMENT" ||
                        entry.entryType === "SERVICE_CHARGE_PAYMENT") &&
                      !isReversed ? (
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
          {totalCount > PAGE_SIZE ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] px-4 py-3 text-xs text-[var(--ink-secondary)]">
              <span className="tabular-nums">
                Showing {offset + 1}–{Math.min(offset + rows.length, totalCount)} of{" "}
                {totalCount} entries (Page {page} of {totalPages})
              </span>
              <div className="flex items-center gap-2">
                {page > 1 ? (
                  <Link
                    href={buildLedgerHref({ page: page - 1 })}
                    className="inline-flex h-8 items-center rounded-lg border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 font-medium text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)]"
                  >
                    Previous
                  </Link>
                ) : null}
                {page < totalPages ? (
                  <Link
                    href={buildLedgerHref({ page: page + 1 })}
                    className="inline-flex h-8 items-center rounded-lg border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 font-medium text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)]"
                  >
                    Next
                  </Link>
                ) : null}
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
