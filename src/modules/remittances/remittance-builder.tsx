"use client";

import {
  Bank,
  Check,
  Copy,
  CurrencyNgn,
  WarningCircle,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { formatDisplayDate } from "@/lib/dates";
import { formatEntryType } from "@/lib/labels";
import { formatMinorUnits } from "@/lib/money";
import { useSubmitLock } from "@/lib/use-submit-lock";
import {
  createAndPayRemittanceAction,
  createRemittanceDraftAction,
} from "./actions";

export interface SerializedUnsettledEntry {
  id: string;
  propertyTitle: string;
  unitLabel: string | null;
  entryType: string;
  direction: "CREDIT" | "DEBIT";
  currency: string;
  amountMinor: string;
  receiptNumber: string | null;
  expenseInstructionRef: string | null;
  description: string;
  transactionDate: string;
}

export function RemittanceBuilder({
  clientId,
  clientName,
  currency,
  canApprove,
  todayIso,
  payoutBank,
  entries,
}: {
  clientId: string;
  clientName: string;
  currency: string;
  canApprove: boolean;
  todayIso: string;
  payoutBank: {
    bankName: string | null;
    accountNumber: string | null;
    accountName: string | null;
  };
  entries: SerializedUnsettledEntry[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const { isBusy, isRedirecting, acquire, markRedirecting, release } =
    useSubmitLock();
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    entries.map((e) => e.id),
  );
  const [bankReference, setBankReference] = useState("");
  const [paidDate, setPaidDate] = useState(todayIso);
  const [notes, setNotes] = useState("");
  const [submitMode, setSubmitMode] = useState<"pay" | "draft" | null>(null);
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const totals = useMemo(() => {
    let gross = 0n;
    let deductions = 0n;
    for (const e of entries) {
      if (!selectedSet.has(e.id)) continue;
      const amt = BigInt(e.amountMinor);
      if (e.direction === "CREDIT") {
        gross += amt;
      } else {
        deductions += amt;
      }
    }
    return {
      gross,
      deductions,
      net: gross - deductions,
    };
  }, [entries, selectedSet]);

  function toggle(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  async function handleCopyAccountNumber() {
    if (!payoutBank.accountNumber) return;
    try {
      await navigator.clipboard.writeText(payoutBank.accountNumber);
      setCopiedAccount(true);
      window.setTimeout(() => setCopiedAccount(false), 2000);
    } catch {
      // clipboard unavailable
    }
  }

  async function handleRecordPayoutNow() {
    if (!bankReference.trim()) {
      setError(
        "Enter the bank transfer reference to record payout now, or click \"Save as draft instead\".",
      );
      return;
    }
    if (!acquire()) return;
    setSubmitMode("pay");
    setError(null);
    try {
      const res = await createAndPayRemittanceAction({
        clientId,
        currency,
        ledgerEntryIds: selectedIds,
        bankReference: bankReference.trim(),
        transactionDate: paidDate,
        notes,
      });
      if (!res.ok || !res.data) {
        setError(!res.ok ? res.error : "Unable to record payout.");
        setSubmitMode(null);
        release();
        return;
      }
      toast({
        title: "Payout recorded & statement issued",
        description: `Settled ${formatMinorUnits(totals.net, currency)} for ${clientName} (${res.data.statementNumber}).`,
      });
      markRedirecting();
      router.push(`/remittances/${res.data.id}`);
      router.refresh();
    } catch {
      setError("Network error while recording payout. Please try again.");
      setSubmitMode(null);
      release();
    }
  }

  async function handleSaveDraft() {
    if (!acquire()) return;
    setSubmitMode("draft");
    setError(null);
    try {
      const res = await createRemittanceDraftAction({
        clientId,
        currency,
        ledgerEntryIds: selectedIds,
        notes,
      });
      if (!res.ok || !res.data) {
        setError(!res.ok ? res.error : "Unable to create remittance draft.");
        setSubmitMode(null);
        release();
        return;
      }
      toast({
        title: canApprove
          ? "Remittance draft saved"
          : "Submitted for Principal approval",
        description: `Bundled ${selectedIds.length} unsettled trust entries for ${clientName}.`,
      });
      markRedirecting();
      router.push(`/remittances/${res.data.id}`);
      router.refresh();
    } catch {
      setError("Network error while drafting remittance. Please try again.");
      setSubmitMode(null);
      release();
    }
  }

  const hasBankDetails = Boolean(payoutBank.bankName && payoutBank.accountNumber);

  return (
    <div className="space-y-5">
      <AnimatePresence>
        {error ? (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="flex items-start gap-2 rounded-lg border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-4 py-3 text-xs font-medium text-[var(--status-overdue-fg)]"
          >
            <WarningCircle size={15} weight="fill" className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* 3-Column Fiduciary Totals */}
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--border-hairline)] sm:grid-cols-3">
        <div className="bg-[var(--surface-ledger)] p-4">
          <p className="text-xs text-[var(--ink-secondary)]">Gross rent collected</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--status-active-fg)]">
            {formatMinorUnits(totals.gross, currency)}
          </p>
        </div>
        <div className="bg-[var(--surface-ledger)] p-4">
          <p className="text-xs text-[var(--ink-secondary)]">
            Less: fees &amp; expenses
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--status-overdue-fg)]">
            -{formatMinorUnits(totals.deductions, currency)}
          </p>
        </div>
        <div className="bg-[var(--surface-ledger)] p-4">
          <p className="text-xs text-[var(--ink-secondary)]">
            Net payout to {clientName}
          </p>
          <p
            className={`mt-1 text-lg font-semibold tabular-nums ${
              totals.net < 0n
                ? "text-[var(--status-overdue-fg)]"
                : "text-[var(--accent-chambers)]"
            }`}
          >
            {formatMinorUnits(totals.net, currency)}
          </p>
        </div>
      </div>

      {/* Landlord Payout Bank Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)]/70 px-4 py-3 text-xs">
        <div className="flex items-start gap-2.5 text-[var(--ink-primary)]">
          <Bank
            size={16}
            weight="regular"
            className="mt-0.5 shrink-0 text-[var(--accent-brass)]"
          />
          <div>
            <p className="font-semibold">
              Landlord payout bank account
            </p>
            {hasBankDetails ? (
              <p className="mt-0.5 text-[var(--ink-secondary)]">
                <strong className="text-[var(--ink-primary)]">
                  {payoutBank.bankName}
                </strong>{" "}
                ·{" "}
                <span className="font-mono font-semibold tabular-nums text-[var(--ink-primary)]">
                  {payoutBank.accountNumber}
                </span>
                {payoutBank.accountName ? ` (${payoutBank.accountName})` : ""}
              </p>
            ) : (
              <p className="mt-0.5 text-[var(--ink-secondary)]">
                No payout bank account saved yet for {clientName}.{" "}
                <Link
                  href={`/clients/${clientId}`}
                  className="font-semibold text-[var(--accent-chambers)] hover:underline"
                >
                  Add bank details
                </Link>
              </p>
            )}
          </div>
        </div>
        {hasBankDetails ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleCopyAccountNumber}
          >
            {copiedAccount ? (
              <>
                <Check size={13} weight="bold" />
                Copied
              </>
            ) : (
              <>
                <Copy size={13} weight="regular" />
                Copy account no.
              </>
            )}
          </Button>
        ) : null}
      </div>

      {/* Mobile Cards */}
      <div className="space-y-2.5 md:hidden">
        {entries.map((e) => {
          const checked = selectedSet.has(e.id);
          return (
            <label
              key={e.id}
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                checked
                  ? "border-[var(--accent-chambers)]/50 bg-[var(--surface-ledger)]"
                  : "border-[var(--border-hairline)] bg-[var(--surface-canvas)] opacity-75"
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => toggle(e.id)}
                className="mt-1 h-4 w-4 shrink-0 rounded accent-[var(--accent-chambers)]"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-[var(--ink-primary)]">
                    {e.propertyTitle}
                    {e.unitLabel ? ` — ${e.unitLabel}` : ""}
                  </p>
                  <span
                    className={`shrink-0 text-xs font-semibold tabular-nums ${
                      e.direction === "CREDIT"
                        ? "text-[var(--status-active-fg)]"
                        : "text-[var(--status-overdue-fg)]"
                    }`}
                  >
                    {e.direction === "CREDIT" ? "+" : "-"}
                    {formatMinorUnits(e.amountMinor, e.currency)}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                  {e.description}
                </p>
                <div className="mt-1.5 flex items-center justify-between text-xs text-[var(--ink-muted)]">
                  <span className="tabular-nums">
                    {formatDisplayDate(e.transactionDate)}
                  </span>
                  <Badge tone={e.direction === "CREDIT" ? "active" : "watch"}>
                    {formatEntryType(e.entryType)}
                  </Badge>
                </div>
              </div>
            </label>
          );
        })}
      </div>

      {/* Desktop Table */}
      <div className="hidden overflow-x-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] md:block">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-xs font-medium text-[var(--ink-secondary)]">
              <th className="w-10 px-4 py-2.5">
                <input
                  type="checkbox"
                  aria-label="Toggle all entries"
                  checked={
                    entries.length > 0 && selectedIds.length === entries.length
                  }
                  onChange={(e) =>
                    setSelectedIds(
                      e.target.checked ? entries.map((x) => x.id) : [],
                    )
                  }
                />
              </th>
              <th className="px-4 py-2.5">Date</th>
              <th className="px-4 py-2.5">Property &amp; narration</th>
              <th className="px-4 py-2.5">Type</th>
              <th className="px-4 py-2.5 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-hairline)]">
            {entries.map((e) => (
              <tr key={e.id}>
                <td className="px-4 py-2.5">
                  <input
                    type="checkbox"
                    checked={selectedSet.has(e.id)}
                    onChange={() => toggle(e.id)}
                    aria-label={`Select ${e.description}`}
                  />
                </td>
                <td className="px-4 py-2.5 tabular-nums text-xs text-[var(--ink-secondary)]">
                  {formatDisplayDate(e.transactionDate)}
                </td>
                <td className="px-4 py-2.5">
                  <p className="text-xs font-medium text-[var(--ink-primary)]">
                    {e.propertyTitle}
                    {e.unitLabel ? ` — ${e.unitLabel}` : ""}
                  </p>
                  <p className="text-xs text-[var(--ink-secondary)]">
                    {e.description}
                  </p>
                  {e.receiptNumber || e.expenseInstructionRef ? (
                    <p className="text-xs text-[var(--ink-muted)]">
                      Ref: {e.receiptNumber || e.expenseInstructionRef}
                    </p>
                  ) : null}
                </td>
                <td className="px-4 py-2.5">
                  <Badge tone={e.direction === "CREDIT" ? "active" : "watch"}>
                    {formatEntryType(e.entryType)}
                  </Badge>
                </td>
                <td
                  className={`px-4 py-2.5 text-right tabular-nums font-medium ${
                    e.direction === "CREDIT"
                      ? "text-[var(--status-active-fg)]"
                      : "text-[var(--status-overdue-fg)]"
                  }`}
                >
                  {e.direction === "CREDIT" ? "+" : "-"}
                  {formatMinorUnits(e.amountMinor, e.currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Settlement Action Card */}
      <div className="space-y-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-4 sm:p-5">
        {canApprove ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="remit-bank-ref" required>
                Bank transfer reference
              </FieldLabel>
              <Input
                id="remit-bank-ref"
                disabled={isBusy}
                value={bankReference}
                onChange={(e) => {
                  setBankReference(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="NIP / FT reference from your bank transfer"
              />
              <p className="mt-1 text-[11px] text-[var(--ink-muted)]">
                Required to record payout now. Leave blank if saving a draft for
                later.
              </p>
            </div>
            <div>
              <FieldLabel htmlFor="remit-paid-date" required>
                Payment date
              </FieldLabel>
              <Input
                id="remit-paid-date"
                type="date"
                disabled={isBusy}
                value={paidDate}
                onChange={(e) => setPaidDate(e.target.value)}
                className="tabular-nums"
              />
            </div>
          </div>
        ) : null}

        <div>
          <FieldLabel htmlFor="remit-notes">Statement notes (optional)</FieldLabel>
          <Input
            id="remit-notes"
            disabled={isBusy}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g., Q4 settlement across all Ikoyi and Victoria Island units"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-4">
          <p className="text-xs text-[var(--ink-secondary)]">
            {selectedIds.length} of {entries.length} unsettled entries selected.
          </p>

          {canApprove ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                loading={isBusy && submitMode === "draft"}
                disabled={isBusy || selectedIds.length === 0 || totals.net < 0n}
                onClick={handleSaveDraft}
              >
                {isRedirecting && submitMode === "draft"
                  ? "Opening draft..."
                  : "Save as draft instead"}
              </Button>
              <Button
                type="button"
                loading={isBusy && submitMode === "pay"}
                disabled={isBusy || selectedIds.length === 0 || totals.net < 0n}
                onClick={handleRecordPayoutNow}
              >
                <CurrencyNgn size={16} weight="regular" />
                {isRedirecting && submitMode === "pay"
                  ? "Opening statement..."
                  : isBusy && submitMode === "pay"
                    ? "Recording payout..."
                    : "Record payout & issue statement"}
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              loading={isBusy}
              disabled={isBusy || selectedIds.length === 0 || totals.net < 0n}
              onClick={handleSaveDraft}
            >
              {isRedirecting
                ? "Opening statement..."
                : isBusy
                  ? "Submitting draft..."
                  : "Submit draft for Principal approval"}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
