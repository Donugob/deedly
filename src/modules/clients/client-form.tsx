"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input, Select, Textarea } from "@/components/ui/input";
import { createClientAction, updateClientAction } from "./actions";

interface ClientFormProps {
  defaultCurrency: string;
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

export function ClientForm({ defaultCurrency, initial }: ClientFormProps) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(formData: FormData) {
    setError(null);
    setSaving(true);
    const res = initial
      ? await updateClientAction(initial.id, formData)
      : await createClientAction(formData);
    setSaving(false);

    if (!res.ok) {
      setError(res.error);
      return;
    }

    if (!initial && res.data?.id) {
      router.push(`/clients/${res.data.id}`);
    } else {
      router.refresh();
    }
  }

  return (
    <form action={handleSubmit} className="space-y-4">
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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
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
          <FieldLabel htmlFor="secondaryPhone">Secondary phone</FieldLabel>
          <Input
            id="secondaryPhone"
            name="secondaryPhone"
            defaultValue={initial?.secondaryPhone ?? ""}
            placeholder="Optional"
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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <FieldLabel htmlFor="preferredCurrency">Preferred currency</FieldLabel>
          <Select
            id="preferredCurrency"
            name="preferredCurrency"
            defaultValue={initial?.preferredCurrency ?? defaultCurrency}
          >
            <option value="NGN">NGN</option>
            <option value="USD">USD</option>
            <option value="GBP">GBP</option>
            <option value="EUR">EUR</option>
          </Select>
        </div>
        <div>
          <FieldLabel htmlFor="customCommissionPercent">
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
            placeholder="Leave blank for chamber default"
          />
        </div>
        <div>
          <FieldLabel htmlFor="bankName">Payout bank</FieldLabel>
          <Input
            id="bankName"
            name="bankName"
            defaultValue={initial?.bankName ?? ""}
            placeholder="Zenith Bank"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <FieldLabel htmlFor="accountNumber">Payout account number</FieldLabel>
          <Input
            id="accountNumber"
            name="accountNumber"
            className="tabular-nums"
            defaultValue={initial?.accountNumber ?? ""}
            placeholder="2001234567"
          />
        </div>
        <div>
          <FieldLabel htmlFor="accountName">Payout account name</FieldLabel>
          <Input
            id="accountName"
            name="accountName"
            defaultValue={initial?.accountName ?? ""}
            placeholder="Account holder name"
          />
        </div>
      </div>

      <div>
        <FieldLabel htmlFor="residentialAddress">Residential / correspondence address</FieldLabel>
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

      {error ? (
        <p className="rounded bg-[var(--status-overdue-bg)] px-3 py-2 text-xs text-[var(--status-overdue-fg)]">
          {error}
        </p>
      ) : null}

      <div className="flex items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
        <Button
          type="button"
          variant="secondary"
          onClick={() => router.back()}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Saving..." : initial ? "Save changes" : "Add client"}
        </Button>
      </div>
    </form>
  );
}
