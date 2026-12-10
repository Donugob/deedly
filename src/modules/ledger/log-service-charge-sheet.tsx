"use client";

import { Lightning, WarningCircle } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CurrencyInput, FieldLabel, Input, Select } from "@/components/ui/input";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { useToast } from "@/components/ui/toast";
import { todayIsoUtc } from "@/lib/dates";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { logServiceChargePaymentAction } from "./service-charge-actions";

export function LogServiceChargeSheet({
  tenancyId,
  tenantName,
  currency,
}: {
  tenancyId: string;
  tenantName: string;
  currency: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const { isBusy, acquire, release } = useSubmitLock();
  const [open, setOpen] = useState(false);
  const [amountMajor, setAmountMajor] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("BANK_TRANSFER");
  const [bankReference, setBankReference] = useState("");
  const [description, setDescription] = useState("");
  const [transactionDate, setTransactionDate] = useState(() => todayIsoUtc());
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!acquire()) return;
    setError(null);

    const formData = new FormData();
    formData.set("tenancyId", tenancyId);
    formData.set("amountMajor", amountMajor);
    formData.set("paymentMethod", paymentMethod);
    formData.set("bankReference", bankReference);
    formData.set("description", description);
    formData.set("transactionDate", transactionDate);

    try {
      const res = await logServiceChargePaymentAction(formData);
      if (!res.ok) {
        setError(res.error);
        release();
        return;
      }
      toast({
        title: "Service charge recorded",
        description: res.receiptNumber
          ? `Issued official receipt ${res.receiptNumber} for ${tenantName}.`
          : `Service charge credited for ${tenantName}.`,
      });
      release();
      setAmountMajor("");
      setBankReference("");
      setDescription("");
      setOpen(false);
      router.refresh();
    } catch {
      setError("Network error while recording service charge.");
      release();
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
      >
        <Lightning size={15} weight="regular" />
        <span>Record service charge</span>
      </Button>

      <ResponsiveSheet
        open={open}
        onClose={() => {
          if (!isBusy) setOpen(false);
        }}
        title="Record service charge payment"
        description={`Credited to the isolated Service Charge fund for ${tenantName} (separate from landlord rent trust).`}
        desktopVariant="modal"
        size="md"
        dismissible={!isBusy}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <fieldset disabled={isBusy} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="sc-amount" required>
                  Amount ({currency.trim()})
                </FieldLabel>
                <CurrencyInput
                  id="sc-amount"
                  currency={currency}
                  required
                  value={amountMajor}
                  onChange={(e) => setAmountMajor(e.target.value)}
                  placeholder="e.g., 250,000"
                />
              </div>
              <div>
                <FieldLabel htmlFor="sc-date" required>
                  Payment date
                </FieldLabel>
                <Input
                  id="sc-date"
                  type="date"
                  required
                  value={transactionDate}
                  onChange={(e) => setTransactionDate(e.target.value)}
                  className="tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="sc-method">Payment method</FieldLabel>
                <Select
                  id="sc-method"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                >
                  <option value="BANK_TRANSFER">Bank transfer</option>
                  <option value="POS">POS</option>
                  <option value="CHEQUE">Cheque</option>
                  <option value="CASH">Cash</option>
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="sc-ref">Bank reference</FieldLabel>
                <Input
                  id="sc-ref"
                  value={bankReference}
                  onChange={(e) => setBankReference(e.target.value)}
                  placeholder="NIP / FT reference"
                />
              </div>
            </div>

            <div>
              <FieldLabel htmlFor="sc-desc">Description</FieldLabel>
              <Input
                id="sc-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g., 2026 Estate security, diesel, and waste management service charge"
              />
            </div>
          </fieldset>

          {error ? (
            <div className="flex items-start gap-2 rounded-lg border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--status-overdue-fg)]">
              <WarningCircle size={15} weight="fill" className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          <div className="flex justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
            <Button
              type="button"
              variant="secondary"
              disabled={isBusy}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={isBusy}>
              {isBusy ? "Recording..." : "Record & issue receipt"}
            </Button>
          </div>
        </form>
      </ResponsiveSheet>
    </>
  );
}
