"use client";

import {
  ArrowRight,
  Bank,
  CalendarCheck,
  CheckCircle,
  FilePdf,
  Plus,
  WarningCircle,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { WhatsAppShareButton } from "@/components/domain/whatsapp-share-button";
import { PendingLinkIndicator } from "@/components/layout/nav-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  CurrencyInput,
  FieldLabel,
  Input,
  Select,
} from "@/components/ui/input";
import { FIDUCIARY_EASE } from "@/components/ui/motion";
import { useToast } from "@/components/ui/toast";
import { formatDateRange, formatDisplayDate, todayIsoUtc } from "@/lib/dates";
import { formatCycleStatus } from "@/lib/labels";
import {
  calculateFeeMinor,
  formatBpsAsPercent,
  formatMinorUnits,
  parseMajorToMinor,
} from "@/lib/money";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { buildReceiptWhatsAppText } from "@/lib/whatsapp";
import { logRentPaymentAction } from "./actions";

type PaymentPanelView = "form" | "receipt" | "paid_up";

interface IssuedReceiptState {
  receiptEntryId: string;
  receiptNumber: string;
  amountFormatted: string;
  feeFormatted: string;
  netFormatted: string;
  cycleStatus: string;
  cycleAdvanced: boolean;
  noticeWaiverWarning: boolean;
  paidCycleNumber: number;
  paidPeriodStart: string;
  paidPeriodEnd: string;
  remainingAfterMinor: bigint;
}

export function LogPaymentForm({
  tenancyId,
  clientId,
  openCycleId,
  cycleNumber,
  cycleStatus,
  remainingDueMinor,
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
  isFirstPayment = false,
  isPaidAhead = false,
  paidThroughDate = null,
  lastPaidCycleNumber = null,
  latestReceiptEntryId = null,
  latestReceiptNumber = null,
  forceOpenForm = false,
}: {
  tenancyId: string;
  clientId?: string;
  openCycleId?: string;
  cycleNumber: number;
  cycleStatus: "OPEN" | "PARTIALLY_PAID";
  remainingDueMinor: string;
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
  isFirstPayment?: boolean;
  isPaidAhead?: boolean;
  paidThroughDate?: string | null;
  lastPaidCycleNumber?: number | null;
  latestReceiptEntryId?: string | null;
  latestReceiptNumber?: string | null;
  forceOpenForm?: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const formRef = useRef<HTMLFormElement>(null);

  const [view, setView] = useState<PaymentPanelView>(() =>
    forceOpenForm ? "form" : isPaidAhead ? "paid_up" : "form",
  );
  const [amountInput, setAmountInput] = useState(defaultAmountMajor);
  const [forceAdvanceWithWaiver, setForceAdvanceWithWaiver] = useState(false);
  const [waivedReason, setWaivedReason] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    crypto.randomUUID(),
  );
  const { isBusy, acquire, release } = useSubmitLock();
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<IssuedReceiptState | null>(null);

  // Keep prefilled amount synced with fresh server cycle data whenever the form is not actively open
  useEffect(() => {
    if (view !== "form") {
      setAmountInput(defaultAmountMajor);
    }
  }, [defaultAmountMajor, openCycleId, view]);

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

  function openFreshForm(prefillMajor?: string) {
    setError(null);
    setForceAdvanceWithWaiver(false);
    setWaivedReason("");
    setAmountInput(prefillMajor ?? defaultAmountMajor);
    setIdempotencyKey(crypto.randomUUID());
    setView("form");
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
      const dueBefore = BigInt(remainingDueMinor);
      const remainingAfterMinor = res.data.cycleAdvanced
        ? 0n
        : dueBefore > paidMinor
          ? dueBefore - paidMinor
          : 0n;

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
        paidCycleNumber: cycleNumber,
        paidPeriodStart: periodStart,
        paidPeriodEnd: periodEnd,
        remainingAfterMinor,
      });
      formRef.current?.reset();
      setForceAdvanceWithWaiver(false);
      setWaivedReason("");
      setIdempotencyKey(crypto.randomUUID());
      setView("receipt");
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
    <AnimatePresence mode="wait" initial={false}>
      {view === "receipt" && receipt ? (
        <motion.div
          key="receipt-view"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22, ease: FIDUCIARY_EASE }}
          className="space-y-4"
        >
          <div className="rounded-xl border border-[var(--status-active-border)] bg-[var(--status-active-bg)] p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <CheckCircle
                  size={20}
                  weight="fill"
                  className="mt-0.5 shrink-0 text-[var(--status-active-fg)]"
                />
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-semibold text-[var(--status-active-fg)]">
                      Payment recorded
                    </h2>
                    <span className="rounded-md border border-[var(--status-active-border)] bg-[var(--surface-ledger)] px-2 py-0.5 font-mono text-xs font-semibold text-[var(--accent-chambers)]">
                      {receipt.receiptNumber}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                    {receipt.cycleAdvanced ? (
                      <>
                        Cycle #{receipt.paidCycleNumber} (
                        {formatDateRange(
                          receipt.paidPeriodStart,
                          receipt.paidPeriodEnd,
                        )}
                        ) is now settled in full. The lease has automatically
                        advanced to the next cycle.
                      </>
                    ) : (
                      <>
                        Partial payment recorded for Cycle #
                        {receipt.paidCycleNumber}. Remaining balance:{" "}
                        <strong className="font-semibold tabular-nums text-[var(--ink-primary)]">
                          {formatMinorUnits(
                            receipt.remainingAfterMinor,
                            currency,
                          )}
                        </strong>
                        .
                      </>
                    )}
                  </p>
                </div>
              </div>
              <Badge tone="active" dot>
                {formatCycleStatus(receipt.cycleStatus)}
              </Badge>
            </div>

            {/* 3-Cell Fiduciary Split Breakdown */}
            <div className="mt-4 grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-[var(--status-active-border)]/70 bg-[var(--status-active-border)]/50 sm:grid-cols-3">
              <div className="bg-[var(--surface-ledger)] px-3.5 py-2.5">
                <p className="text-[11px] text-[var(--ink-muted)]">
                  Gross collected
                </p>
                <p className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--ink-primary)]">
                  {receipt.amountFormatted}
                </p>
              </div>
              <div className="bg-[var(--surface-ledger)] px-3.5 py-2.5">
                <p className="text-[11px] text-[var(--ink-muted)]">
                  Chamber fee
                </p>
                <p className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--ink-secondary)]">
                  {receipt.feeFormatted}
                </p>
              </div>
              <div className="bg-[var(--surface-ledger)] px-3.5 py-2.5">
                <p className="text-[11px] text-[var(--ink-muted)]">
                  Net landlord trust
                </p>
                <p className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--accent-chambers)]">
                  {receipt.netFormatted}
                </p>
              </div>
            </div>

            {receipt.noticeWaiverWarning ? (
              <p className="mt-3 rounded-lg border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-3 py-2 text-xs font-medium text-[var(--status-overdue-fg)]">
                Legal warning: An active Notice to Quit is served on this
                tenancy. Accepting rent may waive the notice in law.
              </p>
            ) : null}

            {/* Primary Next Actions */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <a
                href={`/api/receipts/${receipt.receiptEntryId}/pdf`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent-chambers)] px-3.5 text-xs font-medium text-white shadow-xs transition-colors hover:bg-[var(--accent-chambers-hover)]"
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
                  periodStart: receipt.paidPeriodStart,
                  periodEnd: receipt.paidPeriodEnd,
                })}
              />
              {clientId ? (
                <Link
                  href={`/remittances/new?clientId=${clientId}&currency=${currency.trim()}`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--accent-brass-border)] bg-[var(--surface-ledger)] px-3.5 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--accent-brass-soft)]"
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

          {/* Deliberate Secondary Action — Form Stays Hidden Unless Requested */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-3.5">
            {!receipt.cycleAdvanced && receipt.remainingAfterMinor > 0n ? (
              <>
                <p className="text-xs text-[var(--ink-secondary)]">
                  Want to record another installment toward Cycle #
                  {receipt.paidCycleNumber}?
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    openFreshForm(
                      (Number(receipt.remainingAfterMinor) / 100).toString(),
                    )
                  }
                >
                  <Plus size={14} weight="bold" />
                  Log remaining balance (
                  {formatMinorUnits(receipt.remainingAfterMinor, currency)})
                </Button>
              </>
            ) : (
              <>
                <p className="text-xs text-[var(--ink-muted)]">
                  Cycle #{receipt.paidCycleNumber} is complete — no further
                  payment is required right now.
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => openFreshForm(defaultAmountMajor)}
                >
                  Record an advance payment for Cycle #{cycleNumber}
                </Button>
              </>
            )}
          </div>
        </motion.div>
      ) : view === "paid_up" ? (
        <motion.div
          key="paid-up-view"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22, ease: FIDUCIARY_EASE }}
          className="space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--status-active-border)] bg-[var(--status-active-bg)] text-[var(--status-active-fg)]">
                <CalendarCheck size={18} weight="fill" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
                    Rent is paid up to date
                  </h2>
                  <Badge tone="active" dot>
                    Paid through {formatDisplayDate(paidThroughDate)}
                  </Badge>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                  Cycle #{lastPaidCycleNumber ?? Math.max(1, cycleNumber - 1)}{" "}
                  is settled in full. Next rent cycle (#{cycleNumber}) starts on{" "}
                  <span className="tabular-nums font-medium text-[var(--ink-primary)]">
                    {formatDisplayDate(periodStart)}
                  </span>{" "}
                  (
                  <span className="tabular-nums font-medium text-[var(--ink-primary)]">
                    {formatMinorUnits(remainingDueMinor, currency)}
                  </span>
                  ).
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {latestReceiptEntryId ? (
                <a
                  href={`/api/receipts/${latestReceiptEntryId}/pdf`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
                >
                  <FilePdf size={14} weight="regular" />
                  <span>
                    Receipt{" "}
                    {latestReceiptNumber ? `(${latestReceiptNumber})` : "PDF"}
                  </span>
                </a>
              ) : null}
              {clientId ? (
                <Link
                  href={`/remittances/new?clientId=${clientId}&currency=${currency.trim()}`}
                  className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)] px-3 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[#f3e7cb]"
                >
                  <Bank
                    size={14}
                    weight="regular"
                    className="text-[var(--accent-brass)]"
                  />
                  <span>Prepare remittance</span>
                  <PendingLinkIndicator />
                </Link>
              ) : null}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => openFreshForm(defaultAmountMajor)}
              >
                <Plus size={14} weight="bold" />
                Record advance payment
              </Button>
            </div>
          </div>
        </motion.div>
      ) : (
        <motion.div
          key="form-view"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22, ease: FIDUCIARY_EASE }}
          className="space-y-4"
        >
          {/* Contextual Payment Form Header */}
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
                  {isPaidAhead
                    ? `Record advance rent payment (Cycle #${cycleNumber})`
                    : `Log rent payment (Cycle #${cycleNumber})`}
                </h2>
                {isFirstPayment ? (
                  <Badge tone="brass">Next step: Record Cycle #1 rent</Badge>
                ) : isPaidAhead ? (
                  <Badge tone="brass">Advance payment</Badge>
                ) : cycleStatus === "PARTIALLY_PAID" ? (
                  <Badge tone="immediate">Partial balance due</Badge>
                ) : null}
              </div>
              <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                Period {formatDateRange(periodStart, periodEnd)} — Remaining
                due:{" "}
                <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
                  {formatMinorUnits(remainingDueMinor, currency)}
                </span>
              </p>
            </div>
            {isPaidAhead || receipt ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isBusy}
                onClick={() => setView(receipt ? "receipt" : "paid_up")}
              >
                Cancel
              </Button>
            ) : null}
          </div>

          <form ref={formRef} onSubmit={handleSubmit} className="space-y-4">
            <fieldset
              disabled={isBusy}
              className={`space-y-4 transition-opacity ${isBusy ? "opacity-75" : ""}`}
            >
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <div>
                  <FieldLabel htmlFor="amountPaid" required>
                    Amount paid ({currency.trim()})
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
                  <FieldLabel htmlFor="description">
                    Narration (optional)
                  </FieldLabel>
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
                  Fiduciary split ({formatBpsAsPercent(commissionBps)} chamber
                  fee):
                </span>
                <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
                  Fee {previewFee} · Net landlord{" "}
                  <span className="text-[var(--accent-chambers)]">
                    {previewNet}
                  </span>
                </span>
              </div>

              {/* Partial Payment Waiver Toggle + Animated Reason Input */}
              <div className="space-y-2.5">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--ink-secondary)]">
                  <input
                    type="checkbox"
                    checked={forceAdvanceWithWaiver}
                    onChange={(e) =>
                      setForceAdvanceWithWaiver(e.target.checked)
                    }
                    className="h-4 w-4 rounded accent-[var(--accent-chambers)]"
                  />
                  <span>
                    Advance lease cycle even if partial payment (landlord
                    concession / waiver)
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
                  <WarningCircle
                    size={15}
                    weight="fill"
                    className="mt-0.5 shrink-0"
                  />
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
        </motion.div>
      )}
    </AnimatePresence>
  );
}
