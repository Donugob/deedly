"use client";

import {
  Check,
  CheckCircle,
  Copy,
  CurrencyNgn,
  FilePdf,
  WarningCircle,
  XCircle,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { EmailRemittanceButton } from "@/components/domain/email-action-buttons";
import { WhatsAppShareButton } from "@/components/domain/whatsapp-share-button";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/ui/motion";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { useToast } from "@/components/ui/toast";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { buildRemittanceWhatsAppText } from "@/lib/whatsapp";
import {
  approveRemittanceAction,
  markRemittancePaidAction,
  voidRemittanceAction,
} from "./actions";

export function RemittanceControls({
  remittanceId,
  statementNumber,
  clientName,
  clientEmail,
  netFormatted,
  payoutBank,
  status,
  canApprove,
  canVoidPaid,
  todayIso,
  whatsappSummary,
}: {
  remittanceId: string;
  statementNumber?: string;
  clientName?: string;
  clientEmail?: string | null;
  netFormatted?: string;
  payoutBank?: {
    bankName: string | null;
    accountNumber: string | null;
    accountName: string | null;
  };
  status: string;
  canApprove: boolean;
  canVoidPaid: boolean;
  todayIso: string;
  whatsappSummary?: {
    chamberName: string;
    clientName: string;
    clientPhone: string;
    statementNumber: string;
    grossFormatted: string;
    deductionsFormatted: string;
    netFormatted: string;
    statusLabel: string;
    bankReference?: string | null;
  };
}) {
  const router = useRouter();
  const { toast } = useToast();
  const { isBusy: isPending, acquire, release } = useSubmitLock();
  const [error, setError] = useState<string | null>(null);
  const [paySheetOpen, setPaySheetOpen] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [bankReference, setBankReference] = useState("");
  const [paidDate, setPaidDate] = useState(todayIso);
  const [copiedAccount, setCopiedAccount] = useState(false);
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

  async function handlePay(e?: React.FormEvent) {
    e?.preventDefault();
    if (!bankReference.trim()) {
      setPayError("Bank transfer reference is required.");
      return;
    }
    if (!acquire()) return;
    setPayError(null);
    setError(null);
    try {
      const res = await markRemittancePaidAction({
        remittanceId,
        bankReference: bankReference.trim(),
        transactionDate: paidDate,
      });
      if (!res.ok) {
        setPayError(res.error);
        release();
        return;
      }
      setPaySheetOpen(false);
      setBankReference("");
      toast({
        title: "Bank payout recorded",
        description:
          "Bank payout posted to the ledger and client trust balance reconciled.",
      });
      release();
      router.refresh();
    } catch {
      setPayError("Network error while posting payout. Please try again.");
      release();
    }
  }

  async function handleVoid() {
    if (!voidReason.trim()) {
      setError("Please enter a written reason before continuing.");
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
        title: status === "PAID" ? "Payout reversed" : "Payout draft cancelled",
        description:
          status === "PAID"
            ? "A reversal credit restored the landlord's unpaid balance and unlocked the rent entries."
            : "The rent entries have been returned to the landlord's unpaid balance.",
        tone: "info",
      });
      release();
      router.refresh();
    } catch {
      setError("Network error while cancelling payout. Please try again.");
      release();
    }
  }

  async function handleCopyAccount() {
    if (!payoutBank?.accountNumber) return;
    try {
      await navigator.clipboard.writeText(payoutBank.accountNumber);
      setCopiedAccount(true);
      window.setTimeout(() => setCopiedAccount(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  const canPayNow =
    (status === "DRAFT" || status === "APPROVED") && canApprove;
  const canVoidThis =
    status !== "VOIDED" && (status === "PAID" ? canVoidPaid : canApprove);
  const hasBankDetails = Boolean(
    payoutBank?.bankName && payoutBank?.accountNumber,
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {canPayNow ? (
          <Button
            type="button"
            disabled={isPending}
            onClick={() => {
              setPayError(null);
              setPaySheetOpen(true);
            }}
          >
            <CurrencyNgn size={16} weight="regular" />
            Record bank payout
          </Button>
        ) : null}

        {status === "DRAFT" && canApprove ? (
          <Button
            type="button"
            variant="secondary"
            loading={isPending}
            onClick={handleApprove}
          >
            <CheckCircle size={16} weight="regular" />
            Approve for later
          </Button>
        ) : null}

        <a
          href={`/api/remittances/${remittanceId}/pdf`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-9.5 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-ledger)] px-3.5 text-sm font-medium text-[var(--ink-primary)] shadow-[var(--shadow-card)] transition-colors hover:bg-[var(--surface-subtle)]"
        >
          <FilePdf size={16} weight="regular" />
          Download Statement PDF
        </a>

        {statementNumber ? (
          <EmailRemittanceButton
            remittanceId={remittanceId}
            statementNumber={statementNumber}
            defaultEmail={clientEmail}
          />
        ) : null}

        {whatsappSummary ? (
          <WhatsAppShareButton
            phone={whatsappSummary.clientPhone}
            label="Share on WhatsApp"
            text={buildRemittanceWhatsAppText(whatsappSummary)}
          />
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
            {status === "PAID" ? "Reverse payout" : "Cancel draft"}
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

      {/* Record Bank Payout Modal / iOS Bottom Sheet */}
      <ResponsiveSheet
        open={paySheetOpen}
        onClose={() => {
          if (!isPending) setPaySheetOpen(false);
        }}
        size="sm"
        title="Record bank payout"
        description={
          netFormatted && clientName
            ? `Confirm bank transfer of ${netFormatted} to ${clientName}.`
            : "Enter the bank transfer reference to mark this statement paid."
        }
        dismissible={!isPending}
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={isPending}
              onClick={() => setPaySheetOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="remittance-pay-form"
              loading={isPending}
              disabled={!bankReference.trim()}
            >
              {isPending ? "Posting payout..." : "Confirm payout"}
            </Button>
          </div>
        }
      >
        <form
          id="remittance-pay-form"
          onSubmit={handlePay}
          className="space-y-4"
        >
          {hasBankDetails && payoutBank ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)]/70 px-3.5 py-2.5 text-xs">
              <div className="min-w-0">
                <p className="font-semibold text-[var(--ink-primary)]">
                  {payoutBank.bankName}
                </p>
                <p className="mt-0.5 font-mono font-semibold tabular-nums text-[var(--ink-primary)]">
                  {payoutBank.accountNumber}
                </p>
                {payoutBank.accountName ? (
                  <p className="truncate text-[var(--ink-secondary)]">
                    {payoutBank.accountName}
                  </p>
                ) : null}
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleCopyAccount}
              >
                {copiedAccount ? (
                  <>
                    <Check size={13} weight="bold" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy size={13} weight="regular" />
                    Copy
                  </>
                )}
              </Button>
            </div>
          ) : null}

          <div>
            <FieldLabel htmlFor="pay-bank-ref" required>
              Bank transfer reference
            </FieldLabel>
            <Input
              id="pay-bank-ref"
              autoFocus
              required
              disabled={isPending}
              value={bankReference}
              onChange={(e) => {
                setBankReference(e.target.value);
                if (payError) setPayError(null);
              }}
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
              required
              disabled={isPending}
              value={paidDate}
              onChange={(e) => setPaidDate(e.target.value)}
              className="tabular-nums"
            />
          </div>

          {payError ? (
            <div className="flex items-start gap-2 rounded-lg border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-3 py-2 text-xs font-medium text-[var(--status-overdue-fg)]">
              <WarningCircle
                size={14}
                weight="fill"
                className="mt-0.5 shrink-0"
              />
              <span>{payError}</span>
            </div>
          ) : null}
        </form>
      </ResponsiveSheet>

      <ConfirmDialog
        open={voidDialogOpen}
        onClose={() => {
          if (!isPending) setVoidDialogOpen(false);
        }}
        title={
          status === "PAID"
            ? "Reverse this paid-out statement?"
            : "Cancel this payout draft?"
        }
        description={
          status === "PAID"
            ? "This statement is already marked Paid out. Reversing it adds an equal credit back to the landlord's unpaid balance and unlocks the rent entries so you can issue a corrected payout."
            : "Cancelling removes this draft and returns its rent entries to the landlord's unpaid balance so they can be included in a fresh payout."
        }
        confirmLabel={status === "PAID" ? "Confirm reversal" : "Cancel draft"}
        variant="danger"
        loading={isPending}
        confirmDisabled={!voidReason.trim()}
        onConfirm={handleVoid}
      >
        <FieldLabel htmlFor="void-remit-reason" required>
          {status === "PAID"
            ? "Reason for reversing payout"
            : "Reason for cancelling draft"}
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
