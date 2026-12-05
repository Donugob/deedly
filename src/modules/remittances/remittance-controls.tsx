"use client";

import {
  CheckCircle,
  CurrencyNgn,
  FilePdf,
  WarningCircle,
  XCircle,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input } from "@/components/ui/input";
import { ConfirmDialog, FIDUCIARY_EASE } from "@/components/ui/motion";
import { useToast } from "@/components/ui/toast";
import { useSubmitLock } from "@/lib/use-submit-lock";
import {
  approveRemittanceAction,
  markRemittancePaidAction,
  voidRemittanceAction,
} from "./actions";

export function RemittanceControls({
  remittanceId,
  status,
  canApprove,
  canVoidPaid,
  todayIso,
}: {
  remittanceId: string;
  status: string;
  canApprove: boolean;
  canVoidPaid: boolean;
  todayIso: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const { isBusy: isPending, acquire, release } = useSubmitLock();
  const [error, setError] = useState<string | null>(null);
  const [showPayForm, setShowPayForm] = useState(false);
  const [bankReference, setBankReference] = useState("");
  const [paidDate, setPaidDate] = useState(todayIso);
  const [voidDialogOpen, setVoidDialogOpen] = useState(false);
  const [voidReason, setVoidReason] = useState("");

  async function handleApprove() {
    if (!acquire()) return;
    setError(null);
    try {
      const res = await approveRemittanceAction(remittanceId);
      if (!res.ok) {
        setError(res.error);
        release();
        return;
      }
      toast({
        title: "Remittance statement approved",
        description: "Ready to record bank transfer payout to the landlord.",
      });
      release();
      router.refresh();
    } catch {
      setError("Network error while approving remittance. Please try again.");
      release();
    }
  }

  async function handlePay() {
    if (!bankReference.trim()) {
      setError("Bank transfer reference is required.");
      return;
    }
    if (!acquire()) return;
    setError(null);
    try {
      const res = await markRemittancePaidAction({
        remittanceId,
        bankReference: bankReference.trim(),
        transactionDate: paidDate,
      });
      if (!res.ok) {
        setError(res.error);
        release();
        return;
      }
      setShowPayForm(false);
      setBankReference("");
      toast({
        title: "Bank payout recorded",
        description:
          "CLIENT_REMITTANCE debit posted and client trust balance reconciled.",
      });
      release();
      router.refresh();
    } catch {
      setError("Network error while posting payout. Please try again.");
      release();
    }
  }

  async function handleVoid() {
    if (!voidReason.trim()) {
      setError("A written reason is required to void this remittance.");
      return;
    }
    if (!acquire()) return;
    setError(null);
    try {
      const res = await voidRemittanceAction({
        remittanceId,
        voidReason: voidReason.trim(),
      });
      if (!res.ok) {
        setError(res.error);
        release();
        return;
      }
      setVoidDialogOpen(false);
      setVoidReason("");
      toast({
        title: "Remittance statement voided",
        description:
          status === "PAID"
            ? "A VOID_REVERSAL restored the client's trust balance and released entries."
            : "Allocated ledger entries are available for a new remittance batch.",
        tone: "info",
      });
      release();
      router.refresh();
    } catch {
      setError("Network error while voiding remittance. Please try again.");
      release();
    }
  }

  const canVoidThis =
    status !== "VOIDED" && (status === "PAID" ? canVoidPaid : canApprove);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <a
          href={`/api/remittances/${remittanceId}/pdf`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-9.5 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-ledger)] px-3.5 text-sm font-medium text-[var(--ink-primary)] shadow-[var(--shadow-card)] transition-colors hover:bg-[var(--surface-subtle)]"
        >
          <FilePdf size={16} weight="regular" />
          Download Statement PDF
        </a>

        {status === "DRAFT" && canApprove ? (
          <Button type="button" loading={isPending} onClick={handleApprove}>
            <CheckCircle size={16} weight="regular" />
            Approve statement
          </Button>
        ) : null}

        {status === "APPROVED" && canApprove ? (
          <Button
            type="button"
            disabled={isPending}
            onClick={() => setShowPayForm((v) => !v)}
          >
            <CurrencyNgn size={16} weight="regular" />
            {showPayForm ? "Close payout form" : "Record bank payout"}
          </Button>
        ) : null}

        {canVoidThis ? (
          <Button
            type="button"
            variant="danger"
            disabled={isPending}
            onClick={() => {
              setError(null);
              setVoidDialogOpen(true);
            }}
          >
            <XCircle size={16} weight="regular" />
            Void statement
          </Button>
        ) : null}
      </div>

      <AnimatePresence>
        {error ? (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="flex items-start gap-2 rounded-lg border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--status-overdue-fg)]"
          >
            <WarningCircle size={15} weight="fill" className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {showPayForm ? (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: FIDUCIARY_EASE }}
            className="overflow-hidden"
          >
            <div className="grid gap-3.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-4 shadow-[var(--shadow-card)] sm:grid-cols-3">
              <div>
                <FieldLabel htmlFor="pay-bank-ref" required>
                  Bank transfer reference
                </FieldLabel>
                <Input
                  id="pay-bank-ref"
                  value={bankReference}
                  onChange={(e) => setBankReference(e.target.value)}
                  placeholder="NIP / FT reference number"
                />
              </div>
              <div>
                <FieldLabel htmlFor="pay-date" required>
                  Payment date
                </FieldLabel>
                <Input
                  id="pay-date"
                  type="date"
                  value={paidDate}
                  onChange={(e) => setPaidDate(e.target.value)}
                  className="tabular-nums"
                />
              </div>
              <div className="flex items-end justify-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowPayForm(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  loading={isPending}
                  onClick={handlePay}
                >
                  {isPending ? "Posting..." : "Confirm payout"}
                </Button>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <ConfirmDialog
        open={voidDialogOpen}
        onClose={() => {
          if (!isPending) setVoidDialogOpen(false);
        }}
        title="Void this remittance statement?"
        description={
          status === "PAID"
            ? "This statement is already PAID. Voiding it appends a permanent VOID_REVERSAL credit to the trust ledger and unlocks all allocated entries for re-remittance."
            : "Voiding cancels this statement and releases its allocated ledger entries so they can be included in a fresh remittance batch."
        }
        confirmLabel="Confirm void"
        variant="danger"
        loading={isPending}
        confirmDisabled={!voidReason.trim()}
        onConfirm={handleVoid}
      >
        <FieldLabel htmlFor="void-remit-reason" required>
          Reason for voiding statement
        </FieldLabel>
        <Input
          id="void-remit-reason"
          value={voidReason}
          onChange={(e) => setVoidReason(e.target.value)}
          placeholder="e.g., Bank transfer bounced or disputed contractor invoice"
        />
      </ConfirmDialog>
    </div>
  );
}
