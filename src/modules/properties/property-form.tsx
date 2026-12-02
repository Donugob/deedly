"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input, Select, Textarea } from "@/components/ui/input";
import { createPropertyAction } from "./actions";

export function PropertyForm({
  clients,
  defaultClientId,
}: {
  clients: Array<{ id: string; fullName: string }>;
  defaultClientId?: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(formData: FormData) {
    setError(null);
    setSaving(true);
    const res = await createPropertyAction(formData);
    setSaving(false);

    if (!res.ok) {
      setError(res.error);
      return;
    }

    if (res.data?.id) {
      router.push(`/properties/${res.data.id}`);
    } else {
      router.push("/properties");
    }
  }

  return (
    <form action={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <FieldLabel htmlFor="clientId" required>
            Client (landlord)
          </FieldLabel>
          <Select
            id="clientId"
            name="clientId"
            required
            defaultValue={defaultClientId ?? clients[0]?.id ?? ""}
          >
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.fullName}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <FieldLabel htmlFor="propertyType" required>
            Property category
          </FieldLabel>
          <Select id="propertyType" name="propertyType" defaultValue="BLOCK_OF_FLATS">
            <option value="BLOCK_OF_FLATS">Block of flats (multi-unit)</option>
            <option value="COMMERCIAL_PLAZA">Commercial plaza (multi-unit)</option>
            <option value="DUPLEX">Duplex (auto-creates 1 unit)</option>
            <option value="BUNGALOW">Bungalow (auto-creates 1 unit)</option>
            <option value="WAREHOUSE">Warehouse (auto-creates 1 unit)</option>
            <option value="BARE_LAND">Bare land (auto-creates 1 unit)</option>
          </Select>
        </div>
      </div>

      <div>
        <FieldLabel htmlFor="title" required>
          Property title / identifier
        </FieldLabel>
        <Input
          id="title"
          name="title"
          required
          placeholder="Ogunleye Court (Block of 6 Flats)"
        />
      </div>

      <div>
        <FieldLabel htmlFor="addressLine" required>
          Street address
        </FieldLabel>
        <Input
          id="addressLine"
          name="addressLine"
          required
          placeholder="Plot 18, Freedom Way, Ikate"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <FieldLabel htmlFor="lga">LGA</FieldLabel>
          <Input id="lga" name="lga" placeholder="Eti-Osa" />
        </div>
        <div>
          <FieldLabel htmlFor="city" required>
            City
          </FieldLabel>
          <Input id="city" name="city" required placeholder="Lekki" />
        </div>
        <div>
          <FieldLabel htmlFor="state" required>
            State
          </FieldLabel>
          <Input id="state" name="state" required defaultValue="Lagos" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <FieldLabel htmlFor="titleDocumentType">Title document type</FieldLabel>
          <Input
            id="titleDocumentType"
            name="titleDocumentType"
            placeholder="C of O / Deed of Assignment"
          />
        </div>
        <div>
          <FieldLabel htmlFor="titleRegistrationDetails">
            Title registration details
          </FieldLabel>
          <Input
            id="titleRegistrationDetails"
            name="titleRegistrationDetails"
            placeholder="Reg. No. 42/42/2018B"
          />
        </div>
        <div>
          <FieldLabel htmlFor="surveyPlanNumber">Survey plan number</FieldLabel>
          <Input
            id="surveyPlanNumber"
            name="surveyPlanNumber"
            placeholder="LS/D/LA2910"
          />
        </div>
      </div>

      <div>
        <FieldLabel htmlFor="defaultUnitRent">
          Target annual rent (for standalone single-unit properties)
        </FieldLabel>
        <Input
          id="defaultUnitRent"
          name="defaultUnitRent"
          className="tabular-nums"
          placeholder="e.g. 5000000"
        />
      </div>

      <div>
        <FieldLabel htmlFor="notes">Notes</FieldLabel>
        <Textarea
          id="notes"
          name="notes"
          placeholder="Power of Attorney reference, estate restrictions, etc."
        />
      </div>

      {error ? (
        <p className="rounded bg-[var(--status-overdue-bg)] px-3 py-2 text-xs text-[var(--status-overdue-fg)]">
          {error}
        </p>
      ) : null}

      <div className="flex items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
        <Button type="button" variant="secondary" onClick={() => router.back()}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Saving..." : "Add property"}
        </Button>
      </div>
    </form>
  );
}
