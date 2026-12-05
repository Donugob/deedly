"use client";

import { CheckCircle, WarningCircle } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input, Select, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { updateChamberSettingsAction } from "./actions";

export function ChamberSettingsForm({
  chamber,
  readOnly,
}: {
  chamber: {
    name: string;
    rcNumber: string | null;
    email: string;
    phone: string | null;
    address: string | null;
    letterheadHeader: string | null;
    letterheadFooter: string | null;
    bankName: string | null;
    bankAccountNumber: string | null;
    bankAccountName: string | null;
    defaultCurrency: string;
    defaultCommissionBps: number;
  };
  readOnly: boolean;
}) {
  const { toast } = useToast();
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const { isBusy, acquire, release } = useSubmitLock();

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (readOnly || !acquire()) return;
    setError(null);
    setSavedNotice(false);

    const formData = new FormData(e.currentTarget);

    try {
      const res = await updateChamberSettingsAction(formData);

      if (!res.ok) {
        setError(res.error);
        release();
        return;
      }

      setSavedNotice(true);
      toast({
        title: "Chamber settings saved",
        description:
          "Updated letterhead, trust bank, and default fee rules are now live.",
      });
      release();
    } catch {
      setError("Network error while saving settings. Please try again.");
      release();
    }
  }

  const disabled = readOnly || isBusy;

  return (
    <form
      onSubmit={handleSubmit}
      onChange={() => {
        if (savedNotice) setSavedNotice(false);
      }}
      className="space-y-6"
    >
      <div className={`space-y-6 transition-opacity ${isBusy ? "opacity-75" : ""}`}>
      {/* Group 1: Chamber Identity */}
      <fieldset disabled={disabled} className="space-y-4">
        <legend className="text-sm font-semibold text-[var(--ink-primary)]">
          Chamber identity
        </legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="name" required>
              Chamber name
            </FieldLabel>
            <Input
              id="name"
              name="name"
              required
              disabled={readOnly}
              defaultValue={chamber.name}
            />
          </div>
          <div>
            <FieldLabel htmlFor="rcNumber">CAC / BN number</FieldLabel>
            <Input
              id="rcNumber"
              name="rcNumber"
              disabled={readOnly}
              defaultValue={chamber.rcNumber ?? ""}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="email" required>
              Official email
            </FieldLabel>
            <Input
              id="email"
              name="email"
              type="email"
              required
              disabled={readOnly}
              defaultValue={chamber.email}
            />
          </div>
          <div>
            <FieldLabel htmlFor="phone">Phone</FieldLabel>
            <Input
              id="phone"
              name="phone"
              disabled={readOnly}
              defaultValue={chamber.phone ?? ""}
            />
          </div>
        </div>

        <div>
          <FieldLabel htmlFor="address">Chamber office address</FieldLabel>
          <Textarea
            id="address"
            name="address"
            disabled={readOnly}
            defaultValue={chamber.address ?? ""}
          />
        </div>
      </fieldset>

      {/* Group 2: Fiduciary Defaults */}
      <fieldset
        disabled={disabled}
        className="space-y-4 border-t border-[var(--border-hairline)] pt-5"
      >
        <legend className="text-sm font-semibold text-[var(--ink-primary)]">
          Fiduciary defaults
        </legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="defaultCurrency">Default currency</FieldLabel>
            <Select
              id="defaultCurrency"
              name="defaultCurrency"
              disabled={readOnly}
              defaultValue={chamber.defaultCurrency.trim()}
            >
              <option value="NGN">NGN (Nigerian Naira)</option>
              <option value="USD">USD (US Dollar)</option>
              <option value="GBP">GBP (British Pound)</option>
              <option value="EUR">EUR (Euro)</option>
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="defaultCommissionPercent">
              Default management commission (%)
            </FieldLabel>
            <Input
              id="defaultCommissionPercent"
              name="defaultCommissionPercent"
              type="number"
              step="0.25"
              min="0"
              max="100"
              disabled={readOnly}
              className="tabular-nums"
              defaultValue={String(chamber.defaultCommissionBps / 100)}
            />
          </div>
        </div>
      </fieldset>

      {/* Group 3: Client Trust Bank */}
      <fieldset
        disabled={disabled}
        className="space-y-4 border-t border-[var(--border-hairline)] pt-5"
      >
        <legend className="text-sm font-semibold text-[var(--ink-primary)]">
          Client trust bank account
        </legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <FieldLabel htmlFor="bankName">Client trust bank</FieldLabel>
            <Input
              id="bankName"
              name="bankName"
              disabled={readOnly}
              defaultValue={chamber.bankName ?? ""}
            />
          </div>
          <div>
            <FieldLabel htmlFor="bankAccountNumber">
              Trust account number
            </FieldLabel>
            <Input
              id="bankAccountNumber"
              name="bankAccountNumber"
              disabled={readOnly}
              className="font-mono tabular-nums"
              defaultValue={chamber.bankAccountNumber ?? ""}
            />
          </div>
          <div>
            <FieldLabel htmlFor="bankAccountName">Trust account name</FieldLabel>
            <Input
              id="bankAccountName"
              name="bankAccountName"
              disabled={readOnly}
              defaultValue={chamber.bankAccountName ?? ""}
            />
          </div>
        </div>
      </fieldset>

      {/* Group 4: PDF Letterhead Branding */}
      <fieldset
        disabled={disabled}
        className="space-y-4 border-t border-[var(--border-hairline)] pt-5"
      >
        <legend className="text-sm font-semibold text-[var(--ink-primary)]">
          PDF letterhead branding
        </legend>
        <div>
          <FieldLabel htmlFor="letterheadHeader">
            Receipt, notice &amp; statement descriptor
          </FieldLabel>
          <Input
            id="letterheadHeader"
            name="letterheadHeader"
            disabled={readOnly}
            defaultValue={chamber.letterheadHeader ?? ""}
            placeholder="Barristers, Solicitors & Property Trustees"
          />
        </div>

        <div>
          <FieldLabel htmlFor="letterheadFooter">Letterhead footer</FieldLabel>
          <Input
            id="letterheadFooter"
            name="letterheadFooter"
            disabled={readOnly}
            defaultValue={chamber.letterheadFooter ?? ""}
            placeholder="Optional disclaimer or chamber tagline"
          />
        </div>
      </fieldset>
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

      {!readOnly ? (
        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[var(--border-hairline)] pt-4">
          <AnimatePresence>
            {savedNotice ? (
              <motion.span
                initial={{ opacity: 0, x: 4 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--status-active-fg)]"
              >
                <CheckCircle size={15} weight="fill" />
                Saved just now
              </motion.span>
            ) : null}
          </AnimatePresence>
          <Button type="submit" loading={isBusy}>
            {isBusy ? "Saving..." : "Save chamber settings"}
          </Button>
        </div>
      ) : null}
    </form>
  );
}
