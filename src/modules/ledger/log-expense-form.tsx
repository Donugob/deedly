"use client";

import { CheckCircle, Plus, WarningCircle } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { CurrencyInput, FieldLabel, Input, Select } from "@/components/ui/input";
import { FIDUCIARY_EASE } from "@/components/ui/motion";
import { useToast } from "@/components/ui/toast";
import { formatMinorUnits, parseMajorToMinor } from "@/lib/money";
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
  const [recorded, setRecorded] = useState<{
    amountFormatted: string;
    description: string;
    instructionRef: string;
  } | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!acquire()) return;
    setError(null);

    const formData = new FormData(e.currentTarget);
    const description = String(formData.get("description") || "").trim();
    const instructionRef = String(
      formData.get("expenseInstructionRef") || "",
    ).trim();
    let amountFormatted = amountMajor;
    try {
      amountFormatted = formatMinorUnits(
        parseMajorToMinor(amountMajor),
        defaultCurrency,
      );
    } catch {
      // fallback to raw input
    }

    try {
      const res = await logPropertyExpenseAction(formData);
      if (!res.ok) {
        setError(res.error);
        release();
        return;
      }
      formRef.current?.reset();
      setAmountMajor("");
      setRecorded({
        amountFormatted,
        description,
        instructionRef,
      });
      const fundBucket = String(formData.get("fundBucket") || "LANDLORD_TRUST");
      toast({
        title: "Property expense recorded",
        description:
          fundBucket === "SERVICE_CHARGE"
            ? "Deducted from the Service Charge fund."
            : "Deducted from Landlord Trust and queued for the next client remittance.",
      });
      release();
      router.refresh();
    } catch {
      setError("Network error while recording expense. Please try again.");
      release();
    }
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      {recorded ? (
        <motion.div
          key="expense-recorded"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2, ease: FIDUCIARY_EASE }}
          className="rounded-xl border border-[var(--status-active-border)] bg-[var(--status-active-bg)] p-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <CheckCircle
                size={19}
                weight="fill"
                className="mt-0.5 shrink-0 text-[var(--status-active-fg)]"
              />
              <div>
                <p className="text-sm font-semibold text-[var(--status-active-fg)]">
                  Expense deduction recorded —{" "}
                  <span className="tabular-nums">{recorded.amountFormatted}</span>
                </p>
                <p className="mt-0.5 text-xs text-[var(--ink-primary)]">
                  {recorded.description}
                </p>
                <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                  Instruction ref: {recorded.instructionRef} · Queued for the
                  landlord&apos;s next remittance statement.
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setRecorded(null)}
            >
              <Plus size={14} weight="bold" />
              Record another expense
            </Button>
          </div>
        </motion.div>
      ) : (
        <motion.form
          key="expense-form"
          ref={formRef}
          onSubmit={handleSubmit}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2, ease: FIDUCIARY_EASE }}
          className="space-y-4"
        >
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

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <FieldLabel htmlFor="exp-bucket" required>
            Fund source
          </FieldLabel>
          <Select id="exp-bucket" name="fundBucket" defaultValue="LANDLORD_TRUST">
            <option value="LANDLORD_TRUST">Landlord rent trust</option>
            <option value="SERVICE_CHARGE">Service charge fund</option>
          </Select>
        </div>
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
        </motion.form>
      )}
    </AnimatePresence>
  );
}
