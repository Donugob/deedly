"use client";

import { WarningCircle } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { CurrencyInput, FieldLabel, Input, Select } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { logPropertyExpenseAction } from "./expense-actions";

export function LogExpenseForm({
  properties,
  defaultPropertyId,
  defaultCurrency,
  todayIso,
}: {
  properties: Array<{ id: string; title: string; clientName: string }>;
  defaultPropertyId?: string;
  defaultCurrency: string;
  todayIso: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const { isBusy, acquire, release } = useSubmitLock();
  const [amountMajor, setAmountMajor] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!acquire()) return;
    setError(null);

    const formData = new FormData(e.currentTarget);

    try {
      const res = await logPropertyExpenseAction(formData);
      if (!res.ok) {
        setError(res.error);
        release();
        return;
      }
      formRef.current?.reset();
      setAmountMajor("");
      toast({
        title: "Property expense recorded",
        description:
          "Deducted from Landlord Trust and queued for the next client remittance.",
      });
      release();
      router.refresh();
    } catch {
      setError("Network error while recording expense. Please try again.");
      release();
    }
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="space-y-4">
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

      <fieldset
        disabled={isBusy}
        className={`space-y-4 transition-opacity ${isBusy ? "opacity-75" : ""}`}
      >
      <div className="grid gap-4 sm:grid-cols-3">
        {defaultPropertyId ? (
          <input type="hidden" name="propertyId" value={defaultPropertyId} />
        ) : (
          <div>
            <FieldLabel htmlFor="exp-property" required>
              Property
            </FieldLabel>
            <Select id="exp-property" name="propertyId" required>
              <option value="">Select property...</option>
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.clientName})
                </option>
              ))}
            </Select>
          </div>
        )}

        <div>
          <FieldLabel htmlFor="exp-amount" required>
            Amount ({defaultCurrency})
          </FieldLabel>
          <CurrencyInput
            id="exp-amount"
            name="amountMajor"
            currency={defaultCurrency}
            value={amountMajor}
            onChange={(e) => setAmountMajor(e.target.value)}
            placeholder="150000"
            required
          />
          <input type="hidden" name="currency" value={defaultCurrency} />
        </div>

        <div>
          <FieldLabel htmlFor="exp-date" required>
            Expense date
          </FieldLabel>
          <Input
            id="exp-date"
            name="transactionDate"
            type="date"
            defaultValue={todayIso}
            className="tabular-nums"
            required
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <FieldLabel htmlFor="exp-ref" required>
            Landlord instruction reference
          </FieldLabel>
          <Input
            id="exp-ref"
            name="expenseInstructionRef"
            placeholder="e.g., WhatsApp approval 18 Feb / Letter Ref #12"
            required
          />
        </div>
        <div>
          <FieldLabel htmlFor="exp-desc" required>
            Narration / contractor work
          </FieldLabel>
          <Input
            id="exp-desc"
            name="description"
            placeholder="e.g., Roof waterproofing repair — Invoice #INV-204"
            required
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <FieldLabel htmlFor="exp-method">Payment method</FieldLabel>
          <Select id="exp-method" name="paymentMethod" defaultValue="BANK_TRANSFER">
            <option value="BANK_TRANSFER">Bank transfer</option>
            <option value="CASH">Cash disbursement</option>
            <option value="CHEQUE">Cheque</option>
          </Select>
        </div>
        <div>
          <FieldLabel htmlFor="exp-bank-ref">Bank / voucher reference</FieldLabel>
          <Input
            id="exp-bank-ref"
            name="bankReference"
            placeholder="Optional transfer or voucher ref"
          />
        </div>
      </div>
      </fieldset>

      <div className="flex justify-end">
        <Button type="submit" loading={isBusy}>
          {isBusy ? "Recording expense..." : "Record expense deduction"}
        </Button>
      </div>
    </form>
  );
}
