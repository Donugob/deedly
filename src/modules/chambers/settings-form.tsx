"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input, Select, Textarea } from "@/components/ui/input";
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
  const [status, setStatus] = useState<{ type: "ok" | "error"; text: string } | null>(
    null,
  );
  const [saving, setSaving] = useState(false);

  async function handleSubmit(formData: FormData) {
    setStatus(null);
    setSaving(true);
    const res = await updateChamberSettingsAction(formData);
    setSaving(false);

    if (!res.ok) {
      setStatus({ type: "error", text: res.error });
    } else {
      setStatus({ type: "ok", text: "Chamber settings saved." });
    }
  }

  return (
    <form action={handleSubmit} className="space-y-4">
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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <FieldLabel htmlFor="defaultCurrency">Default currency</FieldLabel>
          <Select
            id="defaultCurrency"
            name="defaultCurrency"
            disabled={readOnly}
            defaultValue={chamber.defaultCurrency}
          >
            <option value="NGN">NGN</option>
            <option value="USD">USD</option>
            <option value="GBP">GBP</option>
            <option value="EUR">EUR</option>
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
          <FieldLabel htmlFor="bankAccountNumber">Trust account number</FieldLabel>
          <Input
            id="bankAccountNumber"
            name="bankAccountNumber"
            disabled={readOnly}
            className="tabular-nums"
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

      <div>
        <FieldLabel htmlFor="letterheadHeader">Receipt & statement letterhead header</FieldLabel>
        <Input
          id="letterheadHeader"
          name="letterheadHeader"
          disabled={readOnly}
          defaultValue={chamber.letterheadHeader ?? ""}
          placeholder="BARRISTERS, SOLICITORS & PROPERTY TRUSTEES"
        />
      </div>

      <div>
        <FieldLabel htmlFor="letterheadFooter">Letterhead footer</FieldLabel>
        <Input
          id="letterheadFooter"
          name="letterheadFooter"
          disabled={readOnly}
          defaultValue={chamber.letterheadFooter ?? ""}
        />
      </div>

      <div>
        <FieldLabel htmlFor="address">Chamber address</FieldLabel>
        <Textarea
          id="address"
          name="address"
          disabled={readOnly}
          defaultValue={chamber.address ?? ""}
        />
      </div>

      {status ? (
        <p
          className={`rounded px-3 py-2 text-xs ${
            status.type === "ok"
              ? "bg-[var(--status-active-bg)] text-[var(--status-active-fg)]"
              : "bg-[var(--status-overdue-bg)] text-[var(--status-overdue-fg)]"
          }`}
        >
          {status.text}
        </p>
      ) : null}

      {!readOnly ? (
        <div className="flex justify-end border-t border-[var(--border-hairline)] pt-4">
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save chamber settings"}
          </Button>
        </div>
      ) : null}
    </form>
  );
}
