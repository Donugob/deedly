"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input, Select } from "@/components/ui/input";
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
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function handleSubmit(formData: FormData) {
    setError(null);
    setSuccess(null);
    startTransition(async () => {
      const res = await logPropertyExpenseAction(formData);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSuccess("Property expense deducted from Landlord Trust ledger.");
      router.refresh();
    });
  }

  return (
    <form action={handleSubmit} className="space-y-4">
      {error ? (
        <div className="rounded-md border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-3 py-2 text-xs font-medium text-[var(--status-overdue-fg)]">
          {error}
        </div>
      ) : null}
      {success ? (
        <div className="rounded-md border border-[var(--status-active-border)] bg-[var(--status-active-bg)] px-3 py-2 text-xs font-medium text-[var(--status-active-fg)]">
          {success}
        </div>
      ) : null}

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
          <Input
            id="exp-amount"
            name="amountMajor"
            type="text"
            inputMode="decimal"
            placeholder="e.g., 150000"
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

      <div className="flex justify-end">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Recording expense..." : "Record expense deduction"}
        </Button>
      </div>
    </form>
  );
}
