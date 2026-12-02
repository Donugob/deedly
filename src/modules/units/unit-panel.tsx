"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input, Select } from "@/components/ui/input";
import { formatMinorUnits } from "@/lib/money";
import { createUnitAction, updateUnitOverrideAction } from "./actions";

export interface UnitRowItem {
  id: string;
  unitLabel: string;
  unitCategory: string;
  currency: string;
  targetAnnualRentMinor: string;
  availabilityOverride: "NONE" | "UNDER_MAINTENANCE" | "LITIGATION_HOLD";
  isOccupied: boolean;
  activeTenancyId?: string | null;
}

export function UnitPanel({
  propertyId,
  defaultCurrency,
  canWrite,
  units,
}: {
  propertyId: string;
  defaultCurrency: string;
  canWrite: boolean;
  units: UnitRowItem[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleAddUnit(formData: FormData) {
    setError(null);
    setSaving(true);
    formData.set("propertyId", propertyId);
    const res = await createUnitAction(formData);
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    router.refresh();
  }

  async function handleOverrideChange(
    unitId: string,
    value: "NONE" | "UNDER_MAINTENANCE" | "LITIGATION_HOLD",
  ) {
    await updateUnitOverrideAction(unitId, propertyId, value);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <section className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
        <div className="border-b border-[var(--border-hairline)] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
            Rentable units ({units.length})
          </h2>
        </div>

        {units.length === 0 ? (
          <p className="px-5 py-6 text-sm text-[var(--ink-secondary)]">
            No units defined on this property yet. Add flats, shops, or offices
            below.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-xs font-medium text-[var(--ink-secondary)]">
                  <th className="px-4 py-2.5">Unit</th>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5 text-right">Target annual rent</th>
                  <th className="px-4 py-2.5">Occupancy</th>
                  <th className="px-4 py-2.5">Hold status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {units.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3 font-medium text-[var(--ink-primary)]">
                      {u.unitLabel}
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--ink-secondary)]">
                      {u.unitCategory}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-[var(--ink-primary)]">
                      {formatMinorUnits(u.targetAnnualRentMinor, u.currency)}
                    </td>
                    <td className="px-4 py-3">
                      {u.isOccupied && u.activeTenancyId ? (
                        <Link
                          href={`/tenancies/${u.activeTenancyId}`}
                          className="inline-flex items-center gap-1.5 hover:underline"
                        >
                          <Badge tone="active">Occupied</Badge>
                          <span className="text-xs text-[var(--accent-chambers)]">
                            View lease
                          </span>
                        </Link>
                      ) : (
                        <div className="flex items-center gap-2">
                          <Badge tone="neutral">Vacant</Badge>
                          {canWrite ? (
                            <Link
                              href={`/tenancies/new?unitId=${u.id}`}
                              className="text-xs font-medium text-[var(--accent-chambers)] hover:underline"
                            >
                              Assign tenant
                            </Link>
                          ) : null}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {canWrite ? (
                        <Select
                          aria-label={`Availability override for ${u.unitLabel}`}
                          defaultValue={u.availabilityOverride}
                          onChange={(e) =>
                            handleOverrideChange(
                              u.id,
                              e.target.value as
                                | "NONE"
                                | "UNDER_MAINTENANCE"
                                | "LITIGATION_HOLD",
                            )
                          }
                          className="h-8 w-44 text-xs"
                        >
                          <option value="NONE">Normal</option>
                          <option value="UNDER_MAINTENANCE">Under maintenance</option>
                          <option value="LITIGATION_HOLD">Litigation hold</option>
                        </Select>
                      ) : (
                        <Badge
                          tone={
                            u.availabilityOverride === "LITIGATION_HOLD"
                              ? "overdue"
                              : u.availabilityOverride === "UNDER_MAINTENANCE"
                                ? "immediate"
                                : "neutral"
                          }
                        >
                          {u.availabilityOverride === "NONE"
                            ? "Normal"
                            : u.availabilityOverride.replaceAll("_", " ")}
                        </Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {canWrite ? (
        <section className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-5">
          <h3 className="mb-3 text-sm font-semibold text-[var(--ink-primary)]">
            Add rentable unit
          </h3>
          <form action={handleAddUnit} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div>
              <FieldLabel htmlFor="unitLabel" required>
                Unit label
              </FieldLabel>
              <Input
                id="unitLabel"
                name="unitLabel"
                required
                placeholder="Flat 2B / Shop 4"
              />
            </div>
            <div>
              <FieldLabel htmlFor="unitCategory">Category</FieldLabel>
              <Select id="unitCategory" name="unitCategory" defaultValue="RESIDENTIAL">
                <option value="RESIDENTIAL">Residential</option>
                <option value="COMMERCIAL">Commercial</option>
                <option value="INDUSTRIAL">Industrial</option>
                <option value="LAND">Land</option>
              </Select>
            </div>
            <div>
              <FieldLabel htmlFor="targetAnnualRent">
                Target annual rent ({defaultCurrency})
              </FieldLabel>
              <Input
                id="targetAnnualRent"
                name="targetAnnualRent"
                className="tabular-nums"
                placeholder="3500000"
              />
            </div>
            <div className="flex items-end">
              <Button type="submit" disabled={saving} className="w-full">
                {saving ? "Adding..." : "Add unit"}
              </Button>
            </div>
            {error ? (
              <p className="col-span-full rounded bg-[var(--status-overdue-bg)] px-3 py-2 text-xs text-[var(--status-overdue-fg)]">
                {error}
              </p>
            ) : null}
          </form>
        </section>
      ) : null}
    </div>
  );
}
