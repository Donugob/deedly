"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input, Select, Textarea } from "@/components/ui/input";
import { createChamberAction } from "@/modules/chambers/actions";

export default function OnboardingPage() {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(formData: FormData) {
    setError(null);
    setLoading(true);
    const res = await createChamberAction(formData);
    if (res && !res.ok) {
      setError(res.error);
      setLoading(false);
    }
  }

  return (
    <div>
      <h1 className="text-base font-semibold text-[var(--ink-primary)]">
        Configure your chamber workspace
      </h1>
      <p className="mt-1 text-sm text-[var(--ink-secondary)]">
        These details appear on serialized rent receipts and client remittance
        statements.
      </p>

      <form action={handleSubmit} className="mt-5 space-y-4">
        <div>
          <FieldLabel htmlFor="name" required>
            Chamber / firm name
          </FieldLabel>
          <Input
            id="name"
            name="name"
            required
            placeholder="Okafor & Associates Legal Practitioners"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="email" required>
              Official email
            </FieldLabel>
            <Input
              id="email"
              name="email"
              type="email"
              required
              placeholder="info@okaforlaw.ng"
            />
          </div>
          <div>
            <FieldLabel htmlFor="phone">Phone number</FieldLabel>
            <Input id="phone" name="phone" placeholder="+234 803 000 0000" />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="rcNumber">CAC / BN number</FieldLabel>
            <Input id="rcNumber" name="rcNumber" placeholder="BN-1234567" />
          </div>
          <div>
            <FieldLabel htmlFor="defaultCommissionPercent">
              Default management fee (%)
            </FieldLabel>
            <Input
              id="defaultCommissionPercent"
              name="defaultCommissionPercent"
              type="number"
              step="0.25"
              min="0"
              max="100"
              defaultValue="10"
              className="tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="defaultCurrency">Default currency</FieldLabel>
            <Select id="defaultCurrency" name="defaultCurrency" defaultValue="NGN">
              <option value="NGN">NGN (Nigerian Naira)</option>
              <option value="USD">USD (US Dollar)</option>
              <option value="GBP">GBP (British Pound)</option>
              <option value="EUR">EUR (Euro)</option>
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="bankName">Client trust bank</FieldLabel>
            <Input id="bankName" name="bankName" placeholder="GTBank / Zenith" />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="bankAccountNumber">Trust account number</FieldLabel>
            <Input
              id="bankAccountNumber"
              name="bankAccountNumber"
              placeholder="0123456789"
              className="tabular-nums"
            />
          </div>
          <div>
            <FieldLabel htmlFor="bankAccountName">Trust account name</FieldLabel>
            <Input
              id="bankAccountName"
              name="bankAccountName"
              placeholder="Okafor & Associates Client Account"
            />
          </div>
        </div>

        <div>
          <FieldLabel htmlFor="address">Chamber address</FieldLabel>
          <Textarea
            id="address"
            name="address"
            placeholder="14 Adeola Odeku Street, Victoria Island, Lagos"
          />
        </div>

        {error ? (
          <p className="rounded bg-[var(--status-overdue-bg)] px-3 py-2 text-xs text-[var(--status-overdue-fg)]">
            {error}
          </p>
        ) : null}

        <Button type="submit" disabled={loading} className="w-full">
          {loading ? "Creating chamber..." : "Create chamber workspace"}
        </Button>
      </form>
    </div>
  );
}
