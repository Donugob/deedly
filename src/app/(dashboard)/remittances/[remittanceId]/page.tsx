import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { withChamberContext } from "@/db";
import { todayIsoUtc } from "@/lib/dates";
import { formatMinorUnits } from "@/lib/money";
import { hasPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { RemittanceControls } from "@/modules/remittances/remittance-controls";
import { getRemittanceWithDetails } from "@/modules/remittances/service";

export default async function RemittanceDetailPage({
  params,
}: {
  params: Promise<{ remittanceId: string }>;
}) {
  const { remittanceId } = await params;
  const ctx = await requireChamberContext();
  const canApprove = hasPermission(ctx.role, "remittance:approve");
  const canVoidPaid = hasPermission(ctx.role, "ledger:void");

  const detail = await withChamberContext(ctx.chamber.id, (tx) =>
    getRemittanceWithDetails(tx, ctx.chamber.id, remittanceId),
  );

  if (!detail) {
    notFound();
  }

  const { remittance, client, items } = detail;
  const currency = remittance.currency.trim();

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border-hairline)] pb-4">
        <Link
          href="/remittances"
          className="text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
        >
          Client remittances
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl font-semibold tabular-nums tracking-tight text-[var(--ink-primary)]">
            {remittance.statementNumber}
          </h1>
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
        </div>
        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
          Landlord:{" "}
          <Link
            href={`/clients/${client.id}`}
            className="font-medium text-[var(--accent-chambers)] hover:underline"
          >
            {client.fullName}
          </Link>
          {remittance.bankReference
            ? ` · Bank Ref: ${remittance.bankReference}`
            : ""}
        </p>
        {remittance.voidReason ? (
          <p className="mt-1 text-xs font-medium text-[var(--status-overdue-fg)]">
            Voided reason: {remittance.voidReason}
          </p>
        ) : null}
      </div>

      {/* Controls */}
      <RemittanceControls
        remittanceId={remittance.id}
        status={remittance.status}
        canApprove={canApprove}
        canVoidPaid={canVoidPaid}
        todayIso={todayIsoUtc()}
      />

      {/* 3-Column Fiduciary Summary */}
      <section className="grid grid-cols-1 gap-px overflow-hidden rounded-md border border-[var(--border-hairline)] bg-[var(--border-hairline)] sm:grid-cols-3">
        <div className="bg-[var(--surface-ledger)] p-4">
          <p className="text-xs text-[var(--ink-secondary)]">Gross collected</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--status-active-fg)]">
            {formatMinorUnits(remittance.grossCollectedMinor, currency)}
          </p>
        </div>
        <div className="bg-[var(--surface-ledger)] p-4">
          <p className="text-xs text-[var(--ink-secondary)]">
            Fees &amp; expense deductions
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--status-overdue-fg)]">
            -{formatMinorUnits(remittance.totalDeductionsMinor, currency)}
          </p>
        </div>
        <div className="bg-[var(--surface-ledger)] p-4">
          <p className="text-xs text-[var(--ink-secondary)]">Net payout</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--accent-chambers)]">
            {formatMinorUnits(remittance.netPayoutMinor, currency)}
          </p>
        </div>
      </section>

      {/* Allocated Schedule */}
      <section className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
        <div className="border-b border-[var(--border-hairline)] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
            Allocated ledger entries ({items.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-xs font-medium text-[var(--ink-secondary)]">
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Property &amp; particulars</th>
                <th className="px-4 py-2.5">Type</th>
                <th className="px-4 py-2.5 text-right">Collected (+)</th>
                <th className="px-4 py-2.5 text-right">Deductions (-)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {items.map(({ entry, propertyTitle, unitLabel }) => (
                <tr key={entry.id}>
                  <td className="px-4 py-2.5 tabular-nums text-xs text-[var(--ink-secondary)]">
                    {entry.transactionDate}
                  </td>
                  <td className="px-4 py-2.5">
                    <p className="text-xs font-medium text-[var(--ink-primary)]">
                      {propertyTitle}
                      {unitLabel ? ` — ${unitLabel}` : ""}
                    </p>
                    <p className="text-xs text-[var(--ink-secondary)]">
                      {entry.description}
                    </p>
                  </td>
                  <td className="px-4 py-2.5">
                    <Badge tone={entry.direction === "CREDIT" ? "active" : "watch"}>
                      {entry.entryType.replaceAll("_", " ")}
                    </Badge>
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-[var(--status-active-fg)]">
                    {entry.direction === "CREDIT"
                      ? formatMinorUnits(entry.amountMinor, currency)
                      : "—"}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-[var(--status-overdue-fg)]">
                    {entry.direction === "DEBIT"
                      ? formatMinorUnits(entry.amountMinor, currency)
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
