"use client";

import { FilePdf } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { WhatsAppShareButton } from "@/components/domain/whatsapp-share-button";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input, Select } from "@/components/ui/input";
import { todayIsoUtc } from "@/lib/dates";
import {
  calculateFeeMinor,
  formatBpsAsPercent,
  formatMinorUnits,
  parseMajorToMinor,
} from "@/lib/money";
import { buildReceiptWhatsAppText } from "@/lib/whatsapp";
import { logRentPaymentAction } from "./actions";

export function LogPaymentForm({
  tenancyId,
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
  const [amountInput, setAmountInput] = useState(defaultAmountMajor);
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [saving, setSaving] = useState(false);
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

  async function handleSubmit(formData: FormData) {
    setError(null);
    setSaving(true);
    formData.set("tenancyId", tenancyId);
    if (openCycleId) formData.set("rentCycleId", openCycleId);
    formData.set("idempotencyKey", idempotencyKey);

    const res = await logRentPaymentAction(formData);
    setSaving(false);

    if (!res.ok || !res.data) {
      setError(!res.ok ? res.error : "Unable to log payment.");
      return;
    }

    const paidMinor = parseMajorToMinor(String(formData.get("amountPaid") || "0"));
    setReceipt({
      receiptEntryId: res.data.receiptEntryId,
      receiptNumber: res.data.receiptNumber,
      amountFormatted: formatMinorUnits(paidMinor, currency),
      feeFormatted: formatMinorUnits(res.data.managementFeeMinor, currency),
      netFormatted: formatMinorUnits(res.data.netLandlordMinor, currency),
      cycleStatus: res.data.cycleStatus,
      cycleAdvanced: res.data.cycleAdvanced,
      noticeWaiverWarning: res.data.noticeWaiverWarning,
    });
    setIdempotencyKey(crypto.randomUUID());
    router.refresh();
  }

  return (
    <div className="space-y-4">
      {receipt ? (
        <div className="rounded-md border border-emerald-200 bg-[var(--status-active-bg)] p-4">
          <p className="text-sm font-semibold text-[var(--status-active-fg)]">
            Payment logged — {receipt.receiptNumber}
          </p>
          <p className="mt-1 text-xs tabular-nums text-[var(--ink-primary)]">
            Gross: {receipt.amountFormatted} | Chamber fee: {receipt.feeFormatted} | Net landlord trust: {receipt.netFormatted}
          </p>
          <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
            Cycle status: {receipt.cycleStatus}
            {receipt.cycleAdvanced ? " (lease advanced to next cycle)" : ""}
          </p>
          {receipt.noticeWaiverWarning ? (
            <p className="mt-2 rounded bg-[var(--status-overdue-bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--status-overdue-fg)]">
              Legal warning: An active Notice to Quit is served on this tenancy. Accepting rent may waive the notice in law.
            </p>
          ) : null}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <a
              href={`/api/receipts/${receipt.receiptEntryId}/pdf`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--accent-chambers)] px-3 text-xs font-medium text-white hover:bg-[var(--accent-chambers-hover)]"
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
          </div>
        </div>
      ) : null}

      <form action={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <FieldLabel htmlFor="amountPaid" required>
              Amount paid ({currency})
            </FieldLabel>
            <Input
              id="amountPaid"
              name="amountPaid"
              required
              className="tabular-nums"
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
            <Select id="paymentMethod" name="paymentMethod" defaultValue="BANK_TRANSFER">
              <option value="BANK_TRANSFER">Bank transfer</option>
              <option value="CHEQUE">Cheque / bank draft</option>
              <option value="CASH">Cash</option>
              <option value="POS">POS</option>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="bankReference">Bank transfer reference</FieldLabel>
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

        <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2 text-xs">
          <span className="text-[var(--ink-secondary)]">
            Fiduciary split ({formatBpsAsPercent(commissionBps)} fee):
          </span>
          <span className="tabular-nums font-medium text-[var(--ink-primary)]">
            Fee {previewFee} | Net landlord {previewNet}
          </span>
        </div>

        <label className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
          <input type="checkbox" name="forceAdvanceWithWaiver" />
          <span>
            Advance lease cycle even if partial payment (landlord concession / waiver)
          </span>
        </label>

        {error ? (
          <p className="rounded bg-[var(--status-overdue-bg)] px-3 py-2 text-xs text-[var(--status-overdue-fg)]">
            {error}
          </p>
        ) : null}

        <div className="flex justify-end">
          <Button type="submit" disabled={saving}>
            {saving ? "Logging payment..." : "Log rent payment"}
          </Button>
        </div>
      </form>
    </div>
  );
}
