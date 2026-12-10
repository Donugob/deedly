"use client";

import {
  CheckCircle,
  PencilSimple,
  Plus,
  WarningCircle,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CurrencyInput, FieldLabel, Input, Select } from "@/components/ui/input";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { useToast } from "@/components/ui/toast";
import { formatUnitCategory } from "@/lib/labels";
import { formatMinorUnits } from "@/lib/money";
import { useSubmitLock } from "@/lib/use-submit-lock";
import {
  createUnitAction,
  updateUnitAction,
  updateUnitOverrideAction,
} from "./actions";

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
  const addFormRef = useRef<HTMLFormElement>(null);
  const labelInputRef = useRef<HTMLInputElement>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [rentInput, setRentInput] = useState("");
  const [lastAddedLabel, setLastAddedLabel] = useState<string | null>(null);
  const [addError, setAddError] = useState<string | null>(null);

  const [updatingUnitId, setUpdatingUnitId] = useState<string | null>(null);
  const [editingUnit, setEditingUnit] = useState<UnitRowItem | null>(null);
  const [editLabel, setEditLabel] = useState("");
  const [editCategory, setEditCategory] = useState("RESIDENTIAL");
  const [editRent, setEditRent] = useState("");
  const [editError, setEditError] = useState<string | null>(null);

  const editLock = useSubmitLock();
  const addLock = useSubmitLock();

  function startEditUnit(u: UnitRowItem) {
    setEditingUnit(u);
    setEditLabel(u.unitLabel);
    setEditCategory(u.unitCategory);
    const minor = BigInt(u.targetAnnualRentMinor);
    setEditRent(minor > 0n ? (Number(minor) / 100).toString() : "");
    setEditError(null);
  }

  async function handleSaveUnitEdit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingUnit || !editLock.acquire()) return;
    setEditError(null);

    const fd = new FormData();
    fd.set("unitLabel", editLabel.trim());
    fd.set("unitCategory", editCategory);
    fd.set("targetAnnualRent", editRent);

    try {
      const res = await updateUnitAction(editingUnit.id, propertyId, fd);
      if (!res.ok) {
        setEditError(res.error);
        editLock.release();
        return;
      }
      toast({
        title: `${editLabel.trim()} updated`,
        description: "Unit label and target annual rent have been saved.",
      });
      setEditingUnit(null);
      editLock.release();
      router.refresh();
    } catch {
      setEditError("Network error while updating unit.");
      editLock.release();
    }
  }

  async function handleAddUnit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!addLock.acquire()) return;
    setAddError(null);

    const formData = new FormData(e.currentTarget);
    formData.set("propertyId", propertyId);

    try {
      const res = await createUnitAction(formData);
      if (!res.ok) {
        setAddError(res.error);
        addLock.release();
        return;
      }
      const label = String(formData.get("unitLabel") || "Unit").trim();
      addFormRef.current?.reset();
      setRentInput("");
      setLastAddedLabel(label);
      toast({
        title: `${label} added`,
        description: "Ready to assign a tenant whenever vacant.",
      });
      addLock.release();
      router.refresh();
      requestAnimationFrame(() => labelInputRef.current?.focus());
    } catch {
      setAddError("Network error while adding unit. Please try again.");
      addLock.release();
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
    <section className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
      <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-4">
        <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
          Rentable units ({units.length})
        </h2>
        {canWrite ? (
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => {
              setLastAddedLabel(null);
              setAddError(null);
              setAddOpen(true);
            }}
          >
            <Plus size={14} weight="bold" />
            <span>Add unit</span>
          </Button>
        ) : null}
      </div>

      {units.length === 0 ? (
        <div className="px-5 py-8 text-center">
          <p className="text-sm font-medium text-[var(--ink-primary)]">
            No rentable units defined yet
          </p>
          <p className="mt-1 text-xs text-[var(--ink-secondary)]">
            Add each flat, shop, or office so you can assign tenants and track
            rent cycles individually.
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Grouped Inset List */}
          <div className="divide-y divide-[var(--border-hairline)] md:hidden">
            {units.map((u) => (
              <div key={u.id} className="space-y-3 px-4 py-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[var(--ink-primary)]">
                      {u.unitLabel}
                    </p>
                    <p className="text-xs text-[var(--ink-secondary)]">
                      {formatUnitCategory(u.unitCategory)},{" "}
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
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => startEditUnit(u)}
                      >
                        <PencilSimple size={14} weight="regular" />
                        Edit
                      </Button>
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
                        className="h-8 w-36 text-xs"
                      >
                        <option value="NONE">Normal</option>
                        <option value="UNDER_MAINTENANCE">
                          Under maintenance
                        </option>
                        <option value="LITIGATION_HOLD">Litigation hold</option>
                      </Select>
                    </div>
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
                  {canWrite ? (
                    <th className="px-4 py-3 text-right">Edit</th>
                  ) : null}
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
                      {formatUnitCategory(u.unitCategory)}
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
                    {canWrite ? (
                      <td className="px-4 py-3.5 text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => startEditUnit(u)}
                        >
                          <PencilSimple size={14} weight="regular" />
                          Edit
                        </Button>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Edit Unit Modal (Desktop) / iOS Bottom Sheet (Mobile) */}
      <ResponsiveSheet
        open={Boolean(editingUnit)}
        onClose={() => {
          if (!editLock.isBusy) setEditingUnit(null);
        }}
        title={editingUnit ? `Edit ${editingUnit.unitLabel}` : "Edit unit"}
        description="Update the unit label, category, or target annual rent."
        desktopVariant="modal"
        size="sm"
        dismissible={!editLock.isBusy}
      >
        {editingUnit ? (
          <form onSubmit={handleSaveUnitEdit} className="space-y-4">
            <fieldset
              disabled={editLock.isBusy}
              className={`space-y-4 ${editLock.isBusy ? "opacity-75" : ""}`}
            >
              <div>
                <FieldLabel htmlFor="edit-unit-label" required>
                  Unit label
                </FieldLabel>
                <Input
                  id="edit-unit-label"
                  required
                  value={editLabel}
                  onChange={(e) => setEditLabel(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel htmlFor="edit-unit-category">Category</FieldLabel>
                <Select
                  id="edit-unit-category"
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                >
                  <option value="RESIDENTIAL">Residential</option>
                  <option value="COMMERCIAL">Commercial</option>
                  <option value="INDUSTRIAL">Industrial</option>
                  <option value="LAND">Land</option>
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="edit-unit-rent">
                  Target annual rent ({editingUnit.currency.trim()})
                </FieldLabel>
                <CurrencyInput
                  id="edit-unit-rent"
                  currency={editingUnit.currency}
                  value={editRent}
                  onChange={(e) => setEditRent(e.target.value)}
                />
              </div>
            </fieldset>

            {editError ? (
              <div className="flex items-start gap-2 rounded-lg border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-3 py-2 text-xs font-medium text-[var(--status-overdue-fg)]">
                <WarningCircle
                  size={15}
                  weight="fill"
                  className="mt-0.5 shrink-0"
                />
                <span>{editError}</span>
              </div>
            ) : null}

            <div className="flex items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
              <Button
                type="button"
                variant="secondary"
                disabled={editLock.isBusy}
                onClick={() => setEditingUnit(null)}
              >
                Cancel
              </Button>
              <Button type="submit" loading={editLock.isBusy}>
                {editLock.isBusy ? "Saving..." : "Save unit"}
              </Button>
            </div>
          </form>
        ) : null}
      </ResponsiveSheet>

      {/* Add Unit Modal (Desktop) / iOS Bottom Sheet (Mobile) */}
      <ResponsiveSheet
        open={addOpen}
        onClose={() => {
          if (!addLock.isBusy) setAddOpen(false);
        }}
        title="Add rentable unit"
        description="Add a flat, shop, office, or warehouse to this property."
        desktopVariant="modal"
        size="sm"
        dismissible={!addLock.isBusy}
      >
        <div className="space-y-4">
          {lastAddedLabel ? (
            <div className="flex items-center gap-2 rounded-lg border border-[var(--status-active-border)] bg-[var(--status-active-bg)] px-3 py-2.5 text-xs font-medium text-[var(--status-active-fg)]">
              <CheckCircle size={15} weight="fill" className="shrink-0" />
              <span>
                Added <strong>{lastAddedLabel}</strong> — add another unit below
                or close when done.
              </span>
            </div>
          ) : null}

          <form
            ref={addFormRef}
            onSubmit={handleAddUnit}
            className="space-y-4"
          >
            <fieldset
              disabled={addLock.isBusy}
              className={`space-y-4 ${addLock.isBusy ? "opacity-75" : ""}`}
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
            </fieldset>

            {addError ? (
              <div className="flex items-start gap-2 rounded-lg border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-3 py-2 text-xs font-medium text-[var(--status-overdue-fg)]">
                <WarningCircle
                  size={15}
                  weight="fill"
                  className="mt-0.5 shrink-0"
                />
                <span>{addError}</span>
              </div>
            ) : null}

            <div className="flex items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
              <Button
                type="button"
                variant="secondary"
                disabled={addLock.isBusy}
                onClick={() => setAddOpen(false)}
              >
                Done
              </Button>
              <Button type="submit" loading={addLock.isBusy}>
                <Plus size={15} weight="bold" />
                {addLock.isBusy ? "Adding..." : "Add unit"}
              </Button>
            </div>
          </form>
        </div>
      </ResponsiveSheet>
    </section>
  );
}
