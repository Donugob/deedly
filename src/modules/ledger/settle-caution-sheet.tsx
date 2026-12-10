"use client";

import { HandCoins, WarningCircle } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CurrencyInput, FieldLabel, Input, Select } from "@/components/ui/input";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { useToast } from "@/components/ui/toast";
import { todayIsoUtc } from "@/lib/dates";
import { formatMinorUnits } from "@/lib/money";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { settleCautionDepositAction } from "./caution-actions";

export function SettleCautionSheet({
  tenancyId,
  tenantName,
  currency,
  heldMinorStr,
}: {
  tenancyId: string;
  tenantName: string;
  currency: string;
  heldMinorStr: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const { isBusy, acquire, release } = useSubmitLock();
  const heldMinor = BigInt(heldMinorStr);
  const heldMajorDefault = (Number(heldMinor) / 100).toFixed(2);

  const [open, setOpen] = useState(false);
  const [refundMajor, setRefundMajor] = useState(heldMajorDefault);
  const [damageMajor, setDamageMajor] = useState("");
  const [damageReason, setDamageReason] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("BANK_TRANSFER");
  const [bankReference, setBankReference] = useState("");
  const [transactionDate, setTransactionDate] = useState(() => todayIsoUtc());
  const [error, setError] = useState<string | null>(null);

  if (heldMinor <= 0n) return null;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!acquire()) return;
    setError(null);

    const formData = new FormData();
    formData.set("tenancyId", tenancyId);
    formData.set("refundMajor", refundMajor);
    formData.set("damageDeductionMajor", damageMajor);
    formData.set("damageReason", damageReason);
    formData.set("paymentMethod", paymentMethod);
    formData.set("bankReference", bankReference);
    formData.set("transactionDate", transactionDate);

    try {
      const res = await settleCautionDepositAction(formData);
      if (!res.ok) {
        setError(res.error);
        release();
        return;
      }
      toast({
        title: "Caution deposit settled",
        description: `Recorded caution deposit settlement for ${tenantName}.`,
      });
      release();
      setOpen(false);
      router.refresh();
    } catch {
      setError("Network error while settling caution deposit.");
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
          setRefundMajor(heldMajorDefault);
          setDamageMajor("");
          setDamageReason("");
          setError(null);
          setOpen(true);
        }}
      >
        <HandCoins size={15} weight="regular" />
        <span>Settle caution deposit</span>
      </Button>

      <ResponsiveSheet
        open={open}
        onClose={() => {
          if (!isBusy) setOpen(false);
        }}
        title="Settle caution deposit"
        description={`Held balance: ${formatMinorUnits(heldMinor, currency)} for ${tenantName}. Refund in full or record a repair deduction plus net refund.`}
        desktopVariant="modal"
        size="md"
        dismissible={!isBusy}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <fieldset disabled={isBusy} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="caution-refund" hint="Amount returned to tenant">
                  Refund to tenant ({currency.trim()})
                </FieldLabel>
                <CurrencyInput
                  id="caution-refund"
                  currency={currency}
                  value={refundMajor}
                  onChange={(e) => setRefundMajor(e.target.value)}
                />
              </div>

              <div>
                <FieldLabel
                  htmlFor="caution-damage"
                  hint="Optional — retained for repairs/damages"
                >
                  Repair / damage deduction ({currency.trim()})
                </FieldLabel>
                <CurrencyInput
                  id="caution-damage"
                  currency={currency}
                  value={damageMajor}
                  onChange={(e) => setDamageMajor(e.target.value)}
                  placeholder="0.00"
                />
              </div>
            </div>

            {damageMajor.trim() ? (
              <div>
                <FieldLabel htmlFor="caution-damage-reason" required>
                  Reason for repair / damage deduction
                </FieldLabel>
                <Input
                  id="caution-damage-reason"
                  required
                  value={damageReason}
                  onChange={(e) => setDamageReason(e.target.value)}
                  placeholder="e.g., Broken kitchen cabinet and repainting per move-out inspection"
                />
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <FieldLabel htmlFor="caution-method">Method</FieldLabel>
                <Select
                  id="caution-method"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                >
                  <option value="BANK_TRANSFER">Bank transfer</option>
                  <option value="CHEQUE">Cheque</option>
                  <option value="CASH">Cash</option>
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="caution-ref">Bank / voucher ref</FieldLabel>
                <Input
                  id="caution-ref"
                  value={bankReference}
                  onChange={(e) => setBankReference(e.target.value)}
                  placeholder="NIP / transfer ref"
                />
              </div>
              <div>
                <FieldLabel htmlFor="caution-date" required>
                  Settlement date
                </FieldLabel>
                <Input
                  id="caution-date"
                  type="date"
                  required
                  value={transactionDate}
                  onChange={(e) => setTransactionDate(e.target.value)}
                  className="tabular-nums"
                />
              </div>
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
              {isBusy ? "Recording..." : "Record settlement"}
            </Button>
          </div>
        </form>
      </ResponsiveSheet>
    </>
  );
}
