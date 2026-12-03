"use client";

import {
  CheckCircle,
  CurrencyNgn,
  FilePdf,
  XCircle,
} from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input } from "@/components/ui/input";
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
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [showPayForm, setShowPayForm] = useState(false);
  const [bankReference, setBankReference] = useState("");
  const [paidDate, setPaidDate] = useState(todayIso);
  const [showVoidForm, setShowVoidForm] = useState(false);
  const [voidReason, setVoidReason] = useState("");

  function handleApprove() {
    setError(null);
    startTransition(async () => {
      const res = await approveRemittanceAction(remittanceId);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.refresh();
    });
  }

  function handlePay() {
    if (!bankReference.trim()) {
      setError("Bank transfer reference is required.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await markRemittancePaidAction({
        remittanceId,
        bankReference: bankReference.trim(),
        transactionDate: paidDate,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setShowPayForm(false);
      router.refresh();
    });
  }

  function handleVoid() {
    if (!voidReason.trim()) {
      setError("A written reason is required to void this remittance.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await voidRemittanceAction({
        remittanceId,
        voidReason: voidReason.trim(),
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setShowVoidForm(false);
      router.refresh();
    });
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
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--surface-ledger)] px-3.5 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)]"
        >
          <FilePdf size={16} weight="regular" />
          Download Statement PDF
        </a>

        {status === "DRAFT" && canApprove ? (
          <Button type="button" disabled={isPending} onClick={handleApprove}>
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
            Record bank payout
          </Button>
        ) : null}

        {canVoidThis ? (
          <Button
            type="button"
            variant="danger"
            disabled={isPending}
            onClick={() => setShowVoidForm((v) => !v)}
          >
            <XCircle size={16} weight="regular" />
            Void statement
          </Button>
        ) : null}
      </div>

      {error ? (
        <div className="rounded-md border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--status-overdue-fg)]">
          {error}
        </div>
      ) : null}

      {showPayForm ? (
        <div className="grid gap-3 rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-4 sm:grid-cols-3">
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
            <Button type="button" size="sm" disabled={isPending} onClick={handlePay}>
              {isPending ? "Posting..." : "Confirm payout"}
            </Button>
          </div>
        </div>
      ) : null}

      {showVoidForm ? (
        <div className="flex flex-wrap items-end gap-3 rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-4">
          <div className="min-w-[260px] flex-1">
            <FieldLabel htmlFor="void-remit-reason" required>
              Reason for voiding statement
            </FieldLabel>
            <Input
              id="void-remit-reason"
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder="e.g., Bank transfer bounced or disputed contractor invoice"
            />
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setShowVoidForm(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            size="sm"
            disabled={isPending}
            onClick={handleVoid}
          >
            {isPending ? "Voiding..." : "Confirm void"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
