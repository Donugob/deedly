"use client";

import { CheckCircle, Plus, WarningCircle } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CurrencyInput, FieldLabel, Input, Select } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { formatMinorUnits } from "@/lib/money";
import { useSubmitLock } from "@/lib/use-submit-lock";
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
  const { toast } = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const labelInputRef = useRef<HTMLInputElement>(null);
  const [rentInput, setRentInput] = useState("");
  const [lastAddedLabel, setLastAddedLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [updatingUnitId, setUpdatingUnitId] = useState<string | null>(null);
  const { isBusy, acquire, release } = useSubmitLock();

  async function handleAddUnit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!acquire()) return;
    setError(null);

    const formData = new FormData(e.currentTarget);
    formData.set("propertyId", propertyId);

    try {
      const res = await createUnitAction(formData);
      if (!res.ok) {
        setError(res.error);
        release();
        return;
      }
      const label = String(formData.get("unitLabel") || "Unit").trim();
      formRef.current?.reset();
      setRentInput("");
      setLastAddedLabel(label);
      toast({
        title: `${label} added`,
        description: "Ready to assign a tenant whenever vacant.",
      });
      release();
      router.refresh();
      requestAnimationFrame(() => labelInputRef.current?.focus());
    } catch {
      setError("Network error while adding unit. Please try again.");
      release();
    }
  }

  async function handleOverrideChange(
    unitId: string,
    unitLabel: string,
    value: "NONE" | "UNDER_MAINTENANCE" | "LITIGATION_HOLD",
  ) {
    if (updatingUnitId) return;
    setUpdatingUnitId(unitId);
    try {
      await updateUnitOverrideAction(unitId, propertyId, value);
      toast({
        title: `${unitLabel} status updated`,
        description:
          value === "NONE"
            ? "Unit returned to normal availability."
            : `Marked as ${value.replaceAll("_", " ").toLowerCase()}.`,
        tone: "info",
      });
      router.refresh();
    } finally {
      setUpdatingUnitId(null);
    }
  }

  return (
    <div className="space-y-6">
      <section className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] shadow-[var(--shadow-card)]">
        <div className="border-b border-[var(--border-hairline)] px-5 py-4">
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
          <>
            {/* Mobile Unit Cards */}
            <div className="divide-y divide-[var(--border-hairline)] md:hidden">
              {units.map((u) => (
                <div key={u.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-[var(--ink-primary)]">
                        {u.unitLabel}
                      </p>
                      <p className="text-xs text-[var(--ink-secondary)]">
                        {u.unitCategory} ·{" "}
                        <span className="tabular-nums font-medium text-[var(--ink-primary)]">
                          {formatMinorUnits(u.targetAnnualRentMinor, u.currency)}
                        </span>
                      </p>
                    </div>
                    {u.isOccupied && u.activeTenancyId ? (
                      <Link href={`/tenancies/${u.activeTenancyId}`}>
                        <Badge tone="active" dot>
                          Occupied
                        </Badge>
                      </Link>
                    ) : (
                      <Badge tone="neutral">Vacant</Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {u.isOccupied && u.activeTenancyId ? (
                      <Link
                        href={`/tenancies/${u.activeTenancyId}`}
                        className="text-xs font-semibold text-[var(--accent-chambers)] hover:underline"
                      >
                        View active lease
                      </Link>
                    ) : canWrite ? (
                      <Link
                        href={`/tenancies/new?unitId=${u.id}`}
                        className="text-xs font-semibold text-[var(--accent-chambers)] hover:underline"
                      >
                        Assign tenant
                      </Link>
                    ) : null}

                    {canWrite ? (
                      <Select
                        aria-label={`Availability override for ${u.unitLabel}`}
                        defaultValue={u.availabilityOverride}
                        disabled={updatingUnitId === u.id}
                        onChange={(e) =>
                          handleOverrideChange(
                            u.id,
                            u.unitLabel,
                            e.target.value as
                              | "NONE"
                              | "UNDER_MAINTENANCE"
                              | "LITIGATION_HOLD",
                          )
                        }
                        className="h-8 w-40 text-xs"
                      >
                        <option value="NONE">Normal</option>
                        <option value="UNDER_MAINTENANCE">
                          Under maintenance
                        </option>
                        <option value="LITIGATION_HOLD">Litigation hold</option>
                      </Select>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-xs font-medium text-[var(--ink-secondary)]">
                    <th className="px-4 py-3">Unit</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3 text-right">Target annual rent</th>
                    <th className="px-4 py-3">Occupancy</th>
                    <th className="px-4 py-3">Hold status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {units.map((u) => (
                    <tr
                      key={u.id}
                      className="transition-colors hover:bg-[var(--surface-canvas)]/70"
                    >
                      <td className="px-4 py-3.5 font-medium text-[var(--ink-primary)]">
                        {u.unitLabel}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[var(--ink-secondary)]">
                        {u.unitCategory}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums font-medium text-[var(--ink-primary)]">
                        {formatMinorUnits(u.targetAnnualRentMinor, u.currency)}
                      </td>
                      <td className="px-4 py-3.5">
                        {u.isOccupied && u.activeTenancyId ? (
                          <Link
                            href={`/tenancies/${u.activeTenancyId}`}
                            className="inline-flex items-center gap-2 hover:underline"
                          >
                            <Badge tone="active" dot>
                              Occupied
                            </Badge>
                            <span className="text-xs font-semibold text-[var(--accent-chambers)]">
                              View lease
                            </span>
                          </Link>
                        ) : (
                          <div className="flex items-center gap-2">
                            <Badge tone="neutral">Vacant</Badge>
                            {canWrite ? (
                              <Link
                                href={`/tenancies/new?unitId=${u.id}`}
                                className="text-xs font-semibold text-[var(--accent-chambers)] hover:underline"
                              >
                                Assign tenant
                              </Link>
                            ) : null}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        {canWrite ? (
                          <Select
                            aria-label={`Availability override for ${u.unitLabel}`}
                            defaultValue={u.availabilityOverride}
                            disabled={updatingUnitId === u.id}
                            onChange={(e) =>
                              handleOverrideChange(
                                u.id,
                                u.unitLabel,
                                e.target.value as
                                  | "NONE"
                                  | "UNDER_MAINTENANCE"
                                  | "LITIGATION_HOLD",
                              )
                            }
                            className="h-8.5 w-44 text-xs"
                          >
                            <option value="NONE">Normal</option>
                            <option value="UNDER_MAINTENANCE">
                              Under maintenance
                            </option>
                            <option value="LITIGATION_HOLD">
                              Litigation hold
                            </option>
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
          </>
        )}
      </section>

      {canWrite ? (
        <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-5 shadow-[var(--shadow-card)]">
          <h3 className="mb-3.5 text-sm font-semibold text-[var(--ink-primary)]">
            Add rentable unit
          </h3>
          <AnimatePresence>
            {lastAddedLabel ? (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className="mb-3.5 flex items-center gap-2 rounded-lg border border-[var(--status-active-border)] bg-[var(--status-active-bg)] px-3 py-2 text-xs font-medium text-[var(--status-active-fg)]"
              >
                <CheckCircle size={15} weight="fill" className="shrink-0" />
                <span>
                  Added <strong>{lastAddedLabel}</strong> — add another unit
                  below or assign a tenant in the list above.
                </span>
              </motion.div>
            ) : null}
          </AnimatePresence>
          <form
            ref={formRef}
            onSubmit={handleAddUnit}
            className="space-y-3.5"
          >
            <fieldset
              disabled={isBusy}
              className={`grid grid-cols-1 gap-3.5 transition-opacity sm:grid-cols-4 ${isBusy ? "opacity-75" : ""}`}
            >
              <div>
                <FieldLabel htmlFor="unitLabel" required>
                  Unit label
                </FieldLabel>
                <Input
                  ref={labelInputRef}
                  id="unitLabel"
                  name="unitLabel"
                  required
                  placeholder="Flat 2B / Shop 4"
                />
              </div>
              <div>
                <FieldLabel htmlFor="unitCategory">Category</FieldLabel>
                <Select
                  id="unitCategory"
                  name="unitCategory"
                  defaultValue="RESIDENTIAL"
                >
                  <option value="RESIDENTIAL">Residential</option>
                  <option value="COMMERCIAL">Commercial</option>
                  <option value="INDUSTRIAL">Industrial</option>
                  <option value="LAND">Land</option>
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="targetAnnualRent">
                  Target annual rent ({defaultCurrency.trim()})
                </FieldLabel>
                <CurrencyInput
                  id="targetAnnualRent"
                  name="targetAnnualRent"
                  currency={defaultCurrency}
                  value={rentInput}
                  onChange={(e) => setRentInput(e.target.value)}
                  placeholder="3500000"
                />
              </div>
              <div className="flex items-start sm:pt-[22px]">
                <Button
                  type="submit"
                  loading={isBusy}
                  className="h-10 w-full"
                >
                  <Plus size={15} weight="bold" />
                  {isBusy ? "Adding..." : "Add unit"}
                </Button>
              </div>
            </fieldset>

            <AnimatePresence>
              {error ? (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  className="flex items-start gap-2 rounded-lg border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-3 py-2 text-xs font-medium text-[var(--status-overdue-fg)]"
                >
                  <WarningCircle
                    size={15}
                    weight="fill"
                    className="mt-0.5 shrink-0"
                  />
                  <span>{error}</span>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </form>
        </section>
      ) : null}
    </div>
  );
}
