import { ArrowLeft, Bank, Check } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AccessDenied } from "@/components/ui/access-denied";
import { Badge } from "@/components/ui/badge";
import { PageReveal } from "@/components/ui/motion";
import { withChamberContext } from "@/db";
import { formatDisplayDate, todayIsoUtc } from "@/lib/dates";
import { formatEntryType, formatRemittanceStatus } from "@/lib/labels";
import { formatMinorUnits } from "@/lib/money";
import { canAccessRemittances, hasPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { RemittanceControls } from "@/modules/remittances/remittance-controls";
import { getRemittanceWithDetails } from "@/modules/remittances/service";

const PAYOUT_STEPS = [
  { id: 1, key: "DRAFT", label: "Drafted" },
  { id: 2, key: "APPROVED", label: "Approved" },
  { id: 3, key: "PAID", label: "Paid out" },
] as const;

export default async function RemittanceDetailPage({
  params,
}: {
  params: Promise<{ remittanceId: string }>;
}) {
  const { remittanceId } = await params;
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
  const canApprove = hasPermission(ctx.role, "remittance:approve", ctx.chamber.rolePermissions);
  const canVoidPaid = hasPermission(ctx.role, "ledger:void", ctx.chamber.rolePermissions);

  const detail = await withChamberContext(ctx.chamber.id, (tx) =>
    getRemittanceWithDetails(tx, ctx.chamber.id, remittanceId),
  );

  if (!detail) {
    notFound();
  }

  const { remittance, client, items } = detail;
  const currency = remittance.currency.trim();
  const statusLabel = formatRemittanceStatus(remittance.status);
  const grossFormatted = formatMinorUnits(remittance.grossCollectedMinor, currency);
  const deductionsFormatted = formatMinorUnits(
    remittance.totalDeductionsMinor,
    currency,
  );
  const netFormatted = formatMinorUnits(remittance.netPayoutMinor, currency);

  const currentStep =
    remittance.status === "PAID"
      ? 3
      : remittance.status === "APPROVED"
        ? 2
        : 1;

  return (
    <PageReveal className="space-y-6">
      <div className="border-b border-[var(--border-hairline)] pb-4">
        <Link
          href="/remittances"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
        >
          <ArrowLeft size={13} weight="regular" />
          Payouts
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-2.5">
          <h1 className="font-display text-2xl font-semibold tabular-nums tracking-[-0.015em] text-[var(--ink-primary)] sm:text-[26px]">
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
            dot
          >
            {statusLabel}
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
            ? ` · Transfer ref: ${remittance.bankReference}`
            : ""}
        </p>
        {remittance.voidReason ? (
          <p className="mt-1.5 text-xs font-medium text-[var(--status-overdue-fg)]">
            Cancellation reason: {remittance.voidReason}
          </p>
        ) : null}
      </div>

      {/* Connected Progress Stepper (shown only while payout is still in flight) */}
      {remittance.status === "DRAFT" || remittance.status === "APPROVED" ? (
        <nav
          aria-label="Payout progress"
          className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] px-4 py-3.5"
        >
          <ol className="flex items-center justify-between gap-2">
            {PAYOUT_STEPS.map((step, index) => {
              const done = currentStep > step.id || remittance.status === "PAID";
              const active =
                currentStep === step.id && remittance.status !== "PAID";
              return (
                <li
                  key={step.key}
                  className="flex flex-1 items-center gap-2 last:flex-none"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                        done
                          ? "bg-[var(--status-active-fg)] text-white"
                          : active
                            ? "border-2 border-[var(--accent-chambers)] bg-[var(--accent-chambers-soft)] text-[var(--accent-chambers)]"
                            : "border border-[var(--border-strong)] bg-[var(--surface-canvas)] text-[var(--ink-muted)]"
                      }`}
                    >
                      {done ? <Check size={12} weight="bold" /> : step.id}
                    </span>
                    <span
                      className={`whitespace-nowrap text-xs font-medium ${
                        done
                          ? "text-[var(--status-active-fg)]"
                          : active
                            ? "font-semibold text-[var(--accent-chambers)]"
                            : "text-[var(--ink-muted)]"
                      }`}
                    >
                      {step.label}
                    </span>
                  </div>
                  {index < PAYOUT_STEPS.length - 1 ? (
                    <span
                      aria-hidden="true"
                      className={`h-px flex-1 ${
                        done
                          ? "bg-[var(--status-active-fg)]/45"
                          : "bg-[var(--border-hairline)]"
                      }`}
                    />
                  ) : null}
                </li>
              );
            })}
          </ol>
        </nav>
      ) : null}

      {/* Real-World Bank Transfer Helper when ready to pay */}
      {remittance.status === "APPROVED" ||
      (remittance.status === "DRAFT" && canApprove) ? (
        <div className="flex items-start gap-3 rounded-xl border border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)] px-4 py-3.5 text-xs text-[var(--ink-primary)]">
          <Bank
            size={18}
            weight="regular"
            className="mt-0.5 shrink-0 text-[var(--accent-brass)]"
          />
          <div>
            <p className="font-semibold">
              Next step: Send {netFormatted} from your chamber&apos;s bank app
            </p>
            <p className="mt-0.5 leading-relaxed text-[var(--ink-secondary)]">
              Deedly does not debit your bank automatically. Transfer{" "}
              <strong className="tabular-nums text-[var(--ink-primary)]">
                {netFormatted}
              </strong>{" "}
              to{" "}
              <strong className="text-[var(--ink-primary)]">
                {client.bankName && client.accountNumber
                  ? `${client.bankName} · ${client.accountNumber} (${client.accountName || client.fullName})`
                  : `${client.fullName} (update payout bank details on their landlord profile)`}
              </strong>
              , then click <strong>Record bank payout</strong> below to enter
              the transfer reference and close this statement.
            </p>
          </div>
        </div>
      ) : null}

      {/* Controls */}
      <RemittanceControls
        remittanceId={remittance.id}
        statementNumber={remittance.statementNumber}
        clientName={client.fullName}
        clientEmail={client.email}
        netFormatted={netFormatted}
        payoutBank={{
          bankName: client.bankName,
          accountNumber: client.accountNumber,
          accountName: client.accountName,
        }}
        status={remittance.status}
        canApprove={canApprove}
        canVoidPaid={canVoidPaid}
        todayIso={todayIsoUtc()}
        whatsappSummary={{
          chamberName: ctx.chamber.name,
          clientName: client.fullName,
          clientPhone: client.phone,
          statementNumber: remittance.statementNumber,
          grossFormatted,
          deductionsFormatted,
          netFormatted,
          statusLabel,
          bankReference: remittance.bankReference,
        }}
      />

      {/* 3-Column Fiduciary Summary */}
      <section className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--border-hairline)] shadow-[var(--shadow-card)] sm:grid-cols-3">
        <div className="bg-[var(--surface-ledger)] p-4">
          <p className="text-xs text-[var(--ink-secondary)]">Gross collected</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--status-active-fg)]">
            {grossFormatted}
          </p>
        </div>
        <div className="bg-[var(--surface-ledger)] p-4">
          <p className="text-xs text-[var(--ink-secondary)]">
            Fees &amp; expense deductions
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--status-overdue-fg)]">
            -{deductionsFormatted}
          </p>
        </div>
        <div className="bg-[var(--surface-ledger)] p-4">
          <p className="text-xs text-[var(--ink-secondary)]">Net payout</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--accent-chambers)]">
            {netFormatted}
          </p>
        </div>
      </section>

      {/* Allocated Schedule */}
      <section className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] shadow-[var(--shadow-card)]">
        <div className="border-b border-[var(--border-hairline)] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
            Included rent &amp; deductions ({items.length})
          </h2>
        </div>

        {/* Mobile Cards */}
        <div className="divide-y divide-[var(--border-hairline)] md:hidden">
          {items.map(({ entry, propertyTitle, unitLabel }) => (
            <div key={entry.id} className="space-y-1.5 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--ink-primary)]">
                    {propertyTitle}
                    {unitLabel ? ` — ${unitLabel}` : ""}
                  </p>
                  <p className="text-xs text-[var(--ink-secondary)]">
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
                  {formatMinorUnits(entry.amountMinor, currency)}
                </span>
              </div>
              <div className="flex items-center justify-between pt-1 text-xs">
                <span className="tabular-nums text-[var(--ink-muted)]">
                  {formatDisplayDate(entry.transactionDate)}
                </span>
                <Badge tone={entry.direction === "CREDIT" ? "active" : "watch"}>
                  {formatEntryType(entry.entryType)}
                </Badge>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto md:block">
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
                    {formatDisplayDate(entry.transactionDate)}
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
                    <Badge
                      tone={entry.direction === "CREDIT" ? "active" : "watch"}
                    >
                      {formatEntryType(entry.entryType)}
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
    </PageReveal>
  );
}
