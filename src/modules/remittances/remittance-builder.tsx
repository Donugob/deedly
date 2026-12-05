"use client";

import { WarningCircle } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { formatMinorUnits } from "@/lib/money";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { createRemittanceDraftAction } from "./actions";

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
  entries,
}: {
  clientId: string;
  clientName: string;
  currency: string;
  entries: SerializedUnsettledEntry[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const { isBusy, isRedirecting, acquire, markRedirecting, release } =
    useSubmitLock();
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    entries.map((e) => e.id),
  );
  const [notes, setNotes] = useState("");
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

  async function handleCreate() {
    if (!acquire()) return;
    setError(null);
    try {
      const res = await createRemittanceDraftAction({
        clientId,
        currency,
        ledgerEntryIds: selectedIds,
        notes,
      });
      if (!res.ok || !res.data) {
        setError(!res.ok ? res.error : "Unable to create remittance.");
        release();
        return;
      }
      toast({
        title: "Remittance statement drafted",
        description: `Bundled ${selectedIds.length} unsettled trust entries for ${clientName}.`,
      });
      markRedirecting();
      router.push(`/remittances/${res.data.id}`);
      router.refresh();
    } catch {
      setError("Network error while drafting remittance. Please try again.");
      release();
    }
  }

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
            Net remittance to {clientName}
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

      <div className="overflow-x-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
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
                  {e.transactionDate}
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
                    <p className="text-[11px] text-[var(--ink-muted)]">
                      Ref: {e.receiptNumber || e.expenseInstructionRef}
                    </p>
                  ) : null}
                </td>
                <td className="px-4 py-2.5">
                  <Badge tone={e.direction === "CREDIT" ? "active" : "watch"}>
                    {e.entryType.replaceAll("_", " ")}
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

      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-4 sm:p-5">
        <FieldLabel htmlFor="remit-notes">Statement notes (optional)</FieldLabel>
        <Input
          id="remit-notes"
          disabled={isBusy}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="e.g., Q4 settlement across all Ikoyi and Victoria Island units"
        />
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[var(--ink-secondary)]">
            {selectedIds.length} of {entries.length} unsettled ledger entries
            selected.
          </p>
          <Button
            type="button"
            loading={isBusy}
            disabled={isBusy || selectedIds.length === 0 || totals.net < 0n}
            onClick={handleCreate}
          >
            {isRedirecting
              ? "Opening statement..."
              : isBusy
                ? "Creating draft..."
                : "Draft remittance statement"}
          </Button>
        </div>
      </div>
    </div>
  );
}
