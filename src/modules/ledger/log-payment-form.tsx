"use client";

import {
  ArrowRight,
  Bank,
  CheckCircle,
  FilePdf,
  WarningCircle,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { WhatsAppShareButton } from "@/components/domain/whatsapp-share-button";
import { PendingLinkIndicator } from "@/components/layout/nav-feedback";
import { Button } from "@/components/ui/button";
import { CurrencyInput, FieldLabel, Input, Select } from "@/components/ui/input";
import { FIDUCIARY_EASE } from "@/components/ui/motion";
import { useToast } from "@/components/ui/toast";
import { todayIsoUtc } from "@/lib/dates";
import {
  calculateFeeMinor,
  formatBpsAsPercent,
  formatMinorUnits,
  parseMajorToMinor,
} from "@/lib/money";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { buildReceiptWhatsAppText } from "@/lib/whatsapp";
import { logRentPaymentAction } from "./actions";

export function LogPaymentForm({
  tenancyId,
  clientId,
  openCycleId,
  defaultAmountMajor,
  currency,
  commissionBps,
  chamberName,
  tenantName,
  tenantPhone,
  propertyTitle,
  unitLabel,
  periodStart,
  periodEnd,
}: {
  tenancyId: string;
  clientId?: string;
  openCycleId?: string;
  defaultAmountMajor: string;
  currency: string;
  commissionBps: number;
  chamberName: string;
  tenantName: string;
  tenantPhone: string;
  propertyTitle: string;
  unitLabel: string;
  periodStart: string;
  periodEnd: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [amountInput, setAmountInput] = useState(defaultAmountMajor);
  const [forceAdvanceWithWaiver, setForceAdvanceWithWaiver] = useState(false);
  const [waivedReason, setWaivedReason] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    crypto.randomUUID(),
  );
  const { isBusy, acquire, release } = useSubmitLock();
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    receiptEntryId: string;
    receiptNumber: string;
    amountFormatted: string;
    feeFormatted: string;
    netFormatted: string;
    cycleStatus: string;
    cycleAdvanced: boolean;
    noticeWaiverWarning: boolean;
  } | null>(null);

  let previewFee = "—";
  let previewNet = "—";
  try {
    if (amountInput.trim()) {
      const minor = parseMajorToMinor(amountInput);
      if (minor > 0n) {
        const fee = calculateFeeMinor(minor, commissionBps);
        previewFee = formatMinorUnits(fee, currency);
        previewNet = formatMinorUnits(minor - fee, currency);
      }
    }
  } catch {
    // ignore preview parse error while user is typing
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (forceAdvanceWithWaiver && waivedReason.trim().length < 3) {
      setError(
        "Enter the landlord's written waiver/concession reason to advance the cycle on a partial payment.",
      );
      return;
    }
    if (!acquire()) return;

    const formData = new FormData(e.currentTarget);
    formData.set("tenancyId", tenancyId);
    if (openCycleId) formData.set("rentCycleId", openCycleId);
    formData.set("idempotencyKey", idempotencyKey);
    if (forceAdvanceWithWaiver) {
      formData.set("forceAdvanceWithWaiver", "on");
      formData.set("waivedReason", waivedReason.trim());
    }

    try {
      const res = await logRentPaymentAction(formData);

      if (!res.ok || !res.data) {
        setError(!res.ok ? res.error : "Unable to log payment.");
        release();
        return;
      }

      const paidMinor = parseMajorToMinor(
        String(formData.get("amountPaid") || "0"),
      );
      const receiptNumber = res.data.receiptNumber;
      setReceipt({
        receiptEntryId: res.data.receiptEntryId,
        receiptNumber,
        amountFormatted: formatMinorUnits(paidMinor, currency),
        feeFormatted: formatMinorUnits(res.data.managementFeeMinor, currency),
        netFormatted: formatMinorUnits(res.data.netLandlordMinor, currency),
        cycleStatus: res.data.cycleStatus,
        cycleAdvanced: res.data.cycleAdvanced,
        noticeWaiverWarning: res.data.noticeWaiverWarning,
      });
      setForceAdvanceWithWaiver(false);
      setWaivedReason("");
      setIdempotencyKey(crypto.randomUUID());
      toast({
        title: `Receipt ${receiptNumber} issued`,
        description: `Net landlord trust credited ${formatMinorUnits(res.data.netLandlordMinor, currency)}.`,
      });
      release();
      router.refresh();
    } catch {
      setError("Network error while logging payment. Please try again.");
      release();
    }
  }

  return (
    <div className="space-y-4">
      <AnimatePresence>
        {receipt ? (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: FIDUCIARY_EASE }}
            className="rounded-xl border border-[var(--status-active-border)] bg-[var(--status-active-bg)] p-4"
          >
            <div className="flex items-start gap-2.5">
              <CheckCircle
                size={18}
                weight="fill"
                className="mt-0.5 shrink-0 text-[var(--status-active-fg)]"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[var(--status-active-fg)]">
                  Payment logged —{" "}
                  <span className="font-mono">{receipt.receiptNumber}</span>
                </p>
                <p className="mt-1 text-xs tabular-nums text-[var(--ink-primary)]">
                  Gross: {receipt.amountFormatted} · Chamber fee:{" "}
                  {receipt.feeFormatted} · Net landlord trust:{" "}
                  <strong className="font-semibold">{receipt.netFormatted}</strong>
                </p>
                <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                  Cycle status: {receipt.cycleStatus}
                  {receipt.cycleAdvanced
                    ? " (lease advanced to next cycle)"
                    : ""}
                </p>
                {receipt.noticeWaiverWarning ? (
                  <p className="mt-2 rounded-lg border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--status-overdue-fg)]">
                    Legal warning: An active Notice to Quit is served on this
                    tenancy. Accepting rent may waive the notice in law.
                  </p>
                ) : null}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <a
                    href={`/api/receipts/${receipt.receiptEntryId}/pdf`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-[var(--accent-chambers)] px-3 text-xs font-medium text-white shadow-xs transition-colors hover:bg-[var(--accent-chambers-hover)]"
                  >
                    <FilePdf size={15} weight="regular" />
                    <span>Download PDF receipt</span>
                  </a>
                  <WhatsAppShareButton
                    phone={tenantPhone}
                    text={buildReceiptWhatsAppText({
                      chamberName,
                      tenantName,
                      receiptNumber: receipt.receiptNumber,
                      amountFormatted: receipt.amountFormatted,
                      propertyTitle,
                      unitLabel,
                      periodStart,
                      periodEnd,
                    })}
                  />
                  {clientId ? (
                    <Link
                      href={`/remittances/new?clientId=${clientId}&currency=${currency.trim()}`}
                      className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-[var(--accent-brass-border)] bg-[var(--surface-ledger)] px-3 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--accent-brass-soft)]"
                    >
                      <Bank
                        size={14}
                        weight="regular"
                        className="text-[var(--accent-brass)]"
                      />
                      <span>Prepare landlord remittance</span>
                      <ArrowRight size={12} weight="bold" />
                      <PendingLinkIndicator />
                    </Link>
                  ) : null}
                </div>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <form onSubmit={handleSubmit} className="space-y-4">
        <fieldset
          disabled={isBusy}
          className={`space-y-4 transition-opacity ${isBusy ? "opacity-75" : ""}`}
        >
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <div>
            <FieldLabel htmlFor="amountPaid" required>
              Amount paid ({currency})
            </FieldLabel>
            <CurrencyInput
              id="amountPaid"
              name="amountPaid"
              currency={currency}
              required
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="2500000"
            />
          </div>
          <div>
            <FieldLabel htmlFor="transactionDate" required>
              Payment date
            </FieldLabel>
            <Input
              id="transactionDate"
              name="transactionDate"
              type="date"
              required
              className="tabular-nums"
              defaultValue={todayIsoUtc()}
            />
          </div>
          <div>
            <FieldLabel htmlFor="paymentMethod" required>
              Payment method
            </FieldLabel>
            <Select
              id="paymentMethod"
              name="paymentMethod"
              defaultValue="BANK_TRANSFER"
            >
              <option value="BANK_TRANSFER">Bank transfer</option>
              <option value="CHEQUE">Cheque / bank draft</option>
              <option value="CASH">Cash</option>
              <option value="POS">POS</option>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="bankReference">
              Bank transfer reference
            </FieldLabel>
            <Input
              id="bankReference"
              name="bankReference"
              placeholder="NIP / Session ID"
            />
          </div>
          <div>
            <FieldLabel htmlFor="description">Narration (optional)</FieldLabel>
            <Input
              id="description"
              name="description"
              placeholder="Part-payment or full annual rent"
            />
          </div>
        </div>

        {/* Live Fiduciary Split Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3.5 py-2.5 text-xs">
          <span className="text-[var(--ink-secondary)]">
            Fiduciary split ({formatBpsAsPercent(commissionBps)} chamber fee):
          </span>
          <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
            Fee {previewFee} · Net landlord{" "}
            <span className="text-[var(--accent-chambers)]">{previewNet}</span>
          </span>
        </div>

        {/* Partial Payment Waiver Toggle + Animated Reason Input (Bug Fix!) */}
        <div className="space-y-2.5">
          <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--ink-secondary)]">
            <input
              type="checkbox"
              checked={forceAdvanceWithWaiver}
              onChange={(e) => setForceAdvanceWithWaiver(e.target.checked)}
              className="h-4 w-4 rounded accent-[var(--accent-chambers)]"
            />
            <span>
              Advance lease cycle even if partial payment (landlord concession /
              waiver)
            </span>
          </label>

          <AnimatePresence initial={false}>
            {forceAdvanceWithWaiver ? (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2, ease: FIDUCIARY_EASE }}
                className="overflow-hidden"
              >
                <div className="rounded-lg border border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)] p-3.5">
                  <FieldLabel
                    htmlFor="waivedReason"
                    required
                    hint="Recorded permanently on the rent cycle & audit trail"
                  >
                    Landlord waiver / concession reference
                  </FieldLabel>
                  <Input
                    id="waivedReason"
                    name="waivedReason"
                    required
                    value={waivedReason}
                    onChange={(e) => setWaivedReason(e.target.value)}
                    placeholder="e.g., Landlord letter of 12 Feb approving ₦200,000 discount"
                  />
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
        </fieldset>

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

        <div className="flex justify-end">
          <Button type="submit" loading={isBusy}>
            {isBusy ? "Logging payment..." : "Log rent payment"}
          </Button>
        </div>
      </form>
    </div>
  );
}
