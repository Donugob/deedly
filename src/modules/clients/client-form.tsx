"use client";

import { CheckCircle, WarningCircle } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input, Select, Textarea } from "@/components/ui/input";
import { CollapsibleSection } from "@/components/ui/motion";
import { useToast } from "@/components/ui/toast";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { createClientAction, updateClientAction } from "./actions";

interface ClientFormProps {
  defaultCurrency: string;
  onSuccess?: () => void;
  initial?: {
    id: string;
    clientType: string;
    fullName: string;
    email: string | null;
    phone: string;
    secondaryPhone: string | null;
    residentialAddress: string | null;
    preferredCurrency: string;
    bankName: string | null;
    accountNumber: string | null;
    accountName: string | null;
    customCommissionBps: number | null;
    notes: string | null;
  };
}

export function ClientForm({
  defaultCurrency,
  onSuccess,
  initial,
}: ClientFormProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const { isBusy, isRedirecting, acquire, markRedirecting, release } =
    useSubmitLock();

  const hasBankDetails = Boolean(
    initial?.bankName || initial?.accountNumber || initial?.accountName,
  );
  const hasNotesOrAddress = Boolean(
    initial?.residentialAddress || initial?.notes || initial?.secondaryPhone,
  );

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!acquire()) return;
    setError(null);
    setSavedNotice(false);

    const formData = new FormData(e.currentTarget);

    try {
      const res = initial
        ? await updateClientAction(initial.id, formData)
        : await createClientAction(formData);

      if (!res.ok) {
        setError(res.error);
        release();
        return;
      }

      toast({
        title: initial ? "Client profile updated" : "Client added",
        description: initial
          ? "Changes have been saved to the chamber ledger."
          : "You can now register properties for this landlord.",
      });

      if (!initial && res.data?.id) {
        markRedirecting();
        router.push(`/clients/${res.data.id}`);
      } else {
        setSavedNotice(true);
        release();
        router.refresh();
        onSuccess?.();
      }
    } catch {
      setError("Network error while saving client. Please try again.");
      release();
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      onChange={() => {
        if (savedNotice) setSavedNotice(false);
      }}
      className="space-y-5"
    >
      <fieldset
        disabled={isBusy}
        className={`space-y-5 transition-opacity ${isBusy ? "opacity-75" : ""}`}
      >
      {/* Core Essentials */}
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="fullName" required>
              Full name / corporate entity
            </FieldLabel>
            <Input
              id="fullName"
              name="fullName"
              required
              defaultValue={initial?.fullName ?? ""}
              placeholder="Engr. Babatunde Ogunleye"
            />
          </div>
          <div>
            <FieldLabel htmlFor="clientType" required>
              Client type
            </FieldLabel>
            <Select
              id="clientType"
              name="clientType"
              defaultValue={initial?.clientType ?? "INDIVIDUAL"}
            >
              <option value="INDIVIDUAL">Individual landlord</option>
              <option value="CORPORATE">Corporate entity</option>
              <option value="ESTATE_TRUST">Estate / family trust</option>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="phone" required>
              Primary phone
            </FieldLabel>
            <Input
              id="phone"
              name="phone"
              required
              defaultValue={initial?.phone ?? ""}
              placeholder="+234 803 000 0000"
            />
          </div>
          <div>
            <FieldLabel htmlFor="email">Email address</FieldLabel>
            <Input
              id="email"
              name="email"
              type="email"
              defaultValue={initial?.email ?? ""}
              placeholder="landlord@example.ng"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="preferredCurrency">
              Preferred settlement currency
            </FieldLabel>
            <Select
              id="preferredCurrency"
              name="preferredCurrency"
              defaultValue={
                (initial?.preferredCurrency ?? defaultCurrency).trim()
              }
            >
              <option value="NGN">NGN (Nigerian Naira)</option>
              <option value="USD">USD (US Dollar)</option>
              <option value="GBP">GBP (British Pound)</option>
              <option value="EUR">EUR (Euro)</option>
            </Select>
          </div>
          <div>
            <FieldLabel
              htmlFor="customCommissionPercent"
              hint="Leave blank to inherit your chamber's default fee"
            >
              Custom management fee (%)
            </FieldLabel>
            <Input
              id="customCommissionPercent"
              name="customCommissionPercent"
              type="number"
              step="0.25"
              min="0"
              max="100"
              className="tabular-nums"
              defaultValue={
                initial?.customCommissionBps != null
                  ? String(initial.customCommissionBps / 100)
                  : ""
              }
              placeholder="Inherit chamber default"
            />
          </div>
        </div>
      </div>

      {/* Progressive Optional Sections */}
      <CollapsibleSection
        title="Payout bank account"
        description="Printed on Client Remittance Statements for bank settlements."
        badge="Optional"
        defaultOpen={hasBankDetails}
        keepMounted
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <FieldLabel htmlFor="bankName">Payout bank</FieldLabel>
            <Input
              id="bankName"
              name="bankName"
              defaultValue={initial?.bankName ?? ""}
              placeholder="Zenith Bank"
            />
          </div>
          <div>
            <FieldLabel htmlFor="accountNumber">Account number</FieldLabel>
            <Input
              id="accountNumber"
              name="accountNumber"
              className="font-mono tabular-nums"
              defaultValue={initial?.accountNumber ?? ""}
              placeholder="2001234567"
            />
          </div>
          <div>
            <FieldLabel htmlFor="accountName">Account holder name</FieldLabel>
            <Input
              id="accountName"
              name="accountName"
              defaultValue={initial?.accountName ?? ""}
              placeholder="Account holder name"
            />
          </div>
        </div>
      </CollapsibleSection>

      <CollapsibleSection
        title="Correspondence address & fiduciary notes"
        description="Secondary phone, formal notice address, and diaspora or retainer instructions."
        badge="Optional"
        defaultOpen={hasNotesOrAddress}
        keepMounted
      >
        <div className="space-y-4">
          <div>
            <FieldLabel htmlFor="secondaryPhone">Secondary phone</FieldLabel>
            <Input
              id="secondaryPhone"
              name="secondaryPhone"
              defaultValue={initial?.secondaryPhone ?? ""}
              placeholder="Optional alternate phone"
            />
          </div>
          <div>
            <FieldLabel htmlFor="residentialAddress">
              Residential / correspondence address
            </FieldLabel>
            <Textarea
              id="residentialAddress"
              name="residentialAddress"
              defaultValue={initial?.residentialAddress ?? ""}
              placeholder="Address for formal notices and statements"
            />
          </div>
          <div>
            <FieldLabel htmlFor="notes">Fiduciary notes</FieldLabel>
            <Textarea
              id="notes"
              name="notes"
              defaultValue={initial?.notes ?? ""}
              placeholder="Retainer instructions, diaspora contact preferences, etc."
            />
          </div>
        </div>
      </CollapsibleSection>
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
              Changes saved
            </motion.span>
          ) : null}
        </AnimatePresence>
        <Button
          type="button"
          variant="secondary"
          disabled={isBusy}
          onClick={() => router.back()}
        >
          Cancel
        </Button>
        <Button type="submit" loading={isBusy}>
          {isRedirecting
            ? "Opening client file..."
            : isBusy
              ? "Saving..."
              : initial
                ? "Save changes"
                : "Add client"}
        </Button>
      </div>
    </form>
  );
}
