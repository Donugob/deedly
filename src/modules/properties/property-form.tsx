"use client";

import {
  CheckCircle,
  Info,
  Plus,
  UserPlus,
  WarningCircle,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  CurrencyInput,
  FieldLabel,
  Input,
  Select,
  Textarea,
} from "@/components/ui/input";
import { CollapsibleSection, FIDUCIARY_EASE } from "@/components/ui/motion";
import { useToast } from "@/components/ui/toast";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { createClientAction } from "@/modules/clients/actions";
import { createPropertyAction, updatePropertyAction } from "./actions";

const SINGLE_UNIT_TYPES = new Set([
  "DUPLEX",
  "BUNGALOW",
  "WAREHOUSE",
  "BARE_LAND",
]);

export interface PropertyFormInitial {
  id: string;
  clientId: string;
  title: string;
  propertyType: string;
  addressLine: string;
  lga: string | null;
  city: string;
  state: string;
  titleDocumentType: string | null;
  titleRegistrationDetails: string | null;
  surveyPlanNumber: string | null;
  notes: string | null;
}

export function PropertyForm({
  clients,
  defaultClientId,
  initial,
  onSuccess,
}: {
  clients: Array<{ id: string; fullName: string }>;
  defaultClientId?: string;
  initial?: PropertyFormInitial;
  onSuccess?: () => void;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const isEdit = Boolean(initial);

  const [clientList, setClientList] = useState(clients);
  const [selectedClientId, setSelectedClientId] = useState(
    initial?.clientId ?? defaultClientId ?? clients[0]?.id ?? "",
  );
  const [propertyType, setPropertyType] = useState(
    initial?.propertyType ?? "BLOCK_OF_FLATS",
  );
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const { isBusy, isRedirecting, acquire, markRedirecting, release } =
    useSubmitLock();

  // Inline "+ New landlord" quick-create state (Create mode)
  const [showQuickLandlord, setShowQuickLandlord] = useState(false);
  const [quickLandlordName, setQuickLandlordName] = useState("");
  const [quickLandlordPhone, setQuickLandlordPhone] = useState("");
  const [quickLandlordType, setQuickLandlordType] = useState("INDIVIDUAL");
  const [creatingLandlord, setCreatingLandlord] = useState(false);
  const [quickLandlordError, setQuickLandlordError] = useState<string | null>(
    null,
  );

  // Quick multi-unit generator state (Create mode)
  const [unitSetupMode, setUnitSetupMode] = useState<
    "later" | "auto" | "custom"
  >("later");
  const [autoUnitCount, setAutoUnitCount] = useState("4");
  const [autoUnitPrefix, setAutoUnitPrefix] = useState("Flat ");
  const [autoUnitRent, setAutoUnitRent] = useState("");
  const [customUnitsText, setCustomUnitsText] = useState("");

  const isSingleUnit = SINGLE_UNIT_TYPES.has(propertyType);

  const generatedUnits = useMemo(() => {
    if (isEdit || isSingleUnit || unitSetupMode === "later") return [];
    if (unitSetupMode === "auto") {
      const n = Math.min(50, Math.max(0, Number.parseInt(autoUnitCount, 10) || 0));
      const prefix = autoUnitPrefix.trim() || "Unit";
      return Array.from({ length: n }, (_, idx) => ({
        unitLabel: `${prefix} ${idx + 1}`.replace(/\s+/g, " "),
        targetAnnualRent: autoUnitRent,
      }));
    }
    return customUnitsText
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 50)
      .map((label) => ({
        unitLabel: label,
        targetAnnualRent: autoUnitRent,
      }));
  }, [
    isEdit,
    isSingleUnit,
    unitSetupMode,
    autoUnitCount,
    autoUnitPrefix,
    autoUnitRent,
    customUnitsText,
  ]);

  async function handleQuickLandlordCreate() {
    if (creatingLandlord) return;
    if (quickLandlordName.trim().length < 2) {
      setQuickLandlordError("Enter the landlord's full name.");
      return;
    }
    if (quickLandlordPhone.trim().length < 5) {
      setQuickLandlordError("Enter a valid phone number.");
      return;
    }

    setQuickLandlordError(null);
    setCreatingLandlord(true);
    try {
      const fd = new FormData();
      fd.set("fullName", quickLandlordName.trim());
      fd.set("phone", quickLandlordPhone.trim());
      fd.set("clientType", quickLandlordType);
      const res = await createClientAction(fd);
      if (!res.ok || !res.data?.id) {
        setQuickLandlordError(!res.ok ? res.error : "Unable to add landlord.");
        setCreatingLandlord(false);
        return;
      }
      const created = { id: res.data.id, fullName: quickLandlordName.trim() };
      setClientList((prev) => [created, ...prev]);
      setSelectedClientId(created.id);
      setQuickLandlordName("");
      setQuickLandlordPhone("");
      setShowQuickLandlord(false);
      toast({
        title: `Landlord ${created.fullName} added`,
        description: "Selected automatically for this property.",
      });
    } catch {
      setQuickLandlordError("Network error while adding landlord.");
    } finally {
      setCreatingLandlord(false);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!acquire()) return;
    setError(null);
    setSavedNotice(false);

    const formData = new FormData(e.currentTarget);
    formData.set("clientId", selectedClientId);
    if (!isEdit && generatedUnits.length > 0) {
      formData.set("initialUnitsJson", JSON.stringify(generatedUnits));
    }

    try {
      const res = initial
        ? await updatePropertyAction(initial.id, formData)
        : await createPropertyAction(formData);

      if (!res.ok) {
        setError(res.error);
        release();
        return;
      }

      if (initial) {
        setSavedNotice(true);
        toast({
          title: "Property details updated",
          description: "Changes have been saved to the property record.",
        });
        release();
        router.refresh();
        onSuccess?.();
        return;
      }

      toast({
        title: "Property registered",
        description: isSingleUnit
          ? "A default Main Premises unit was created automatically."
          : generatedUnits.length > 0
            ? `Created ${generatedUnits.length} rentable unit${generatedUnits.length === 1 ? "" : "s"} automatically.`
            : "You can now add individual flats, shops, or offices.",
      });

      markRedirecting();
      if ("data" in res && res.data?.id) {
        router.push(`/properties/${res.data.id}`);
      } else {
        router.push("/properties");
      }
    } catch {
      setError("Network error while saving property. Please try again.");
      release();
    }
  }

  const hasTitleMetadata = Boolean(
    initial?.titleDocumentType ||
      initial?.titleRegistrationDetails ||
      initial?.surveyPlanNumber ||
      initial?.notes,
  );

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
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <div className="flex items-center justify-between gap-2">
              <FieldLabel htmlFor="clientId" required>
                Landlord (client)
              </FieldLabel>
              {!isEdit ? (
                <button
                  type="button"
                  onClick={() => setShowQuickLandlord((v) => !v)}
                  className="mb-1 inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[var(--accent-chambers)] hover:underline"
                >
                  <UserPlus size={13} weight="bold" />
                  <span>{showQuickLandlord ? "Close" : "+ New landlord"}</span>
                </button>
              ) : null}
            </div>
            <Select
              id="clientId"
              name="clientId"
              required
              value={selectedClientId}
              onChange={(e) => setSelectedClientId(e.target.value)}
            >
              {clientList.map((c) => (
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
            <Select
              id="propertyType"
              name="propertyType"
              value={propertyType}
              onChange={(e) => setPropertyType(e.target.value)}
            >
              <option value="BLOCK_OF_FLATS">
                Block of flats (multi-unit)
              </option>
              <option value="COMMERCIAL_PLAZA">
                Commercial plaza (multi-unit)
              </option>
              <option value="DUPLEX">Duplex (single-unit)</option>
              <option value="BUNGALOW">Bungalow (single-unit)</option>
              <option value="WAREHOUSE">Warehouse (single-unit)</option>
              <option value="BARE_LAND">Bare land (single-unit)</option>
            </Select>
          </div>
        </div>

        {/* Inline Quick-Add Landlord Card */}
        <AnimatePresence initial={false}>
          {!isEdit && showQuickLandlord ? (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2, ease: FIDUCIARY_EASE }}
              className="overflow-hidden"
            >
              <div className="space-y-3 rounded-xl border border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)]/50 p-4">
                <p className="text-xs font-semibold text-[var(--ink-primary)]">
                  Quick-add new landlord (you can add bank details later)
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <FieldLabel htmlFor="quick-landlord-name" required>
                      Full name
                    </FieldLabel>
                    <Input
                      id="quick-landlord-name"
                      value={quickLandlordName}
                      onChange={(e) => setQuickLandlordName(e.target.value)}
                      placeholder="Chief Adeyemi"
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="quick-landlord-phone" required>
                      Phone
                    </FieldLabel>
                    <Input
                      id="quick-landlord-phone"
                      value={quickLandlordPhone}
                      onChange={(e) => setQuickLandlordPhone(e.target.value)}
                      placeholder="+234 803 000 0000"
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="quick-landlord-type">Type</FieldLabel>
                    <Select
                      id="quick-landlord-type"
                      value={quickLandlordType}
                      onChange={(e) => setQuickLandlordType(e.target.value)}
                    >
                      <option value="INDIVIDUAL">Individual landlord</option>
                      <option value="CORPORATE">Corporate owner</option>
                      <option value="ESTATE_TRUST">Estate / trust</option>
                    </Select>
                  </div>
                </div>
                {quickLandlordError ? (
                  <p className="text-xs font-medium text-[var(--status-overdue-fg)]">
                    {quickLandlordError}
                  </p>
                ) : null}
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowQuickLandlord(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    loading={creatingLandlord}
                    onClick={handleQuickLandlordCreate}
                  >
                    <Plus size={14} weight="bold" />
                    {creatingLandlord ? "Adding..." : "Save & select landlord"}
                  </Button>
                </div>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {/* Create-mode Single vs Multi-Unit Setup */}
        {!isEdit ? (
          <AnimatePresence mode="wait" initial={false}>
            {isSingleUnit ? (
              <motion.div
                key="single-unit"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2, ease: FIDUCIARY_EASE }}
                className="overflow-hidden"
              >
                <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--accent-chambers-soft)]/50 p-4">
                  <FieldLabel
                    htmlFor="defaultUnitRent"
                    hint="A default Main Premises rentable unit will be created automatically with this target annual rent."
                  >
                    Target annual rent (NGN)
                  </FieldLabel>
                  <CurrencyInput
                    id="defaultUnitRent"
                    name="defaultUnitRent"
                    currency="NGN"
                    placeholder="e.g. 5,000,000"
                  />
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="multi-unit"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink-primary)]">
                    <Info
                      size={15}
                      weight="regular"
                      className="shrink-0 text-[var(--accent-chambers)]"
                    />
                    <span>Set up flats / shops right away (optional)</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { key: "later", label: "Add later" },
                        { key: "auto", label: "Auto-number" },
                        { key: "custom", label: "Custom names" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setUnitSetupMode(opt.key)}
                        className={`cursor-pointer rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                          unitSetupMode === opt.key
                            ? "bg-[var(--accent-chambers)] text-white"
                            : "border border-[var(--border-hairline)] bg-[var(--surface-ledger)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {unitSetupMode === "auto" ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <FieldLabel htmlFor="autoUnitCount">
                        How many units?
                      </FieldLabel>
                      <Input
                        id="autoUnitCount"
                        type="number"
                        min="1"
                        max="50"
                        value={autoUnitCount}
                        onChange={(e) => setAutoUnitCount(e.target.value)}
                        className="tabular-nums"
                      />
                    </div>
                    <div>
                      <FieldLabel htmlFor="autoUnitPrefix">
                        Name prefix
                      </FieldLabel>
                      <Input
                        id="autoUnitPrefix"
                        value={autoUnitPrefix}
                        onChange={(e) => setAutoUnitPrefix(e.target.value)}
                        placeholder="Flat / Shop / Office"
                      />
                    </div>
                    <div>
                      <FieldLabel htmlFor="autoUnitRent">
                        Default rent (optional)
                      </FieldLabel>
                      <CurrencyInput
                        id="autoUnitRent"
                        currency="NGN"
                        value={autoUnitRent}
                        onChange={(e) => setAutoUnitRent(e.target.value)}
                        placeholder="3,000,000"
                      />
                    </div>
                  </div>
                ) : unitSetupMode === "custom" ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="sm:col-span-2">
                      <FieldLabel htmlFor="customUnitsText">
                        Unit labels (comma-separated)
                      </FieldLabel>
                      <Input
                        id="customUnitsText"
                        value={customUnitsText}
                        onChange={(e) => setCustomUnitsText(e.target.value)}
                        placeholder="Flat 1A, Flat 1B, Flat 2A, Flat 2B"
                      />
                    </div>
                    <div>
                      <FieldLabel htmlFor="customUnitRent">
                        Default rent (optional)
                      </FieldLabel>
                      <CurrencyInput
                        id="customUnitRent"
                        currency="NGN"
                        value={autoUnitRent}
                        onChange={(e) => setAutoUnitRent(e.target.value)}
                        placeholder="3,000,000"
                      />
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[var(--ink-secondary)]">
                    You can add individual flats, shops, or offices right after
                    saving this property.
                  </p>
                )}

                {generatedUnits.length > 0 ? (
                  <p className="text-xs text-[var(--accent-chambers)]">
                    Will create{" "}
                    <strong>
                      {generatedUnits.length} unit
                      {generatedUnits.length === 1 ? "" : "s"}
                    </strong>
                    :{" "}
                    {generatedUnits
                      .slice(0, 6)
                      .map((u) => u.unitLabel)
                      .join(", ")}
                    {generatedUnits.length > 6
                      ? ` + ${generatedUnits.length - 6} more`
                      : ""}
                  </p>
                ) : null}
              </motion.div>
            )}
          </AnimatePresence>
        ) : null}

        <div>
          <FieldLabel htmlFor="title" required>
            Property title / identifier
          </FieldLabel>
          <Input
            id="title"
            name="title"
            required
            defaultValue={initial?.title ?? ""}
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
            defaultValue={initial?.addressLine ?? ""}
            placeholder="Plot 18, Freedom Way, Ikate"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <FieldLabel htmlFor="lga">LGA</FieldLabel>
            <Input
              id="lga"
              name="lga"
              defaultValue={initial?.lga ?? ""}
              placeholder="Eti-Osa"
            />
          </div>
          <div>
            <FieldLabel htmlFor="city" required>
              City
            </FieldLabel>
            <Input
              id="city"
              name="city"
              required
              defaultValue={initial?.city ?? ""}
              placeholder="Lekki"
            />
          </div>
          <div>
            <FieldLabel htmlFor="state" required>
              State
            </FieldLabel>
            <Input
              id="state"
              name="state"
              required
              defaultValue={initial?.state ?? "Lagos"}
            />
          </div>
        </div>

        {/* Collapsible Title & Survey Metadata */}
        <CollapsibleSection
          title="Title instrument, survey plan & notes"
          description="C of O / Deed of Assignment details, registration particulars, and Power of Attorney notes."
          badge="Optional"
          defaultOpen={hasTitleMetadata}
          keepMounted
        >
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <FieldLabel htmlFor="titleDocumentType">
                  Title document type
                </FieldLabel>
                <Input
                  id="titleDocumentType"
                  name="titleDocumentType"
                  defaultValue={initial?.titleDocumentType ?? ""}
                  placeholder="C of O / Deed of Assignment"
                />
              </div>
              <div>
                <FieldLabel htmlFor="titleRegistrationDetails">
                  Registration details
                </FieldLabel>
                <Input
                  id="titleRegistrationDetails"
                  name="titleRegistrationDetails"
                  defaultValue={initial?.titleRegistrationDetails ?? ""}
                  placeholder="Reg. No. 42/42/2018B"
                />
              </div>
              <div>
                <FieldLabel htmlFor="surveyPlanNumber">
                  Survey plan number
                </FieldLabel>
                <Input
                  id="surveyPlanNumber"
                  name="surveyPlanNumber"
                  defaultValue={initial?.surveyPlanNumber ?? ""}
                  placeholder="LS/D/LA2910"
                />
              </div>
            </div>

            <div>
              <FieldLabel htmlFor="notes">Notes</FieldLabel>
              <Textarea
                id="notes"
                name="notes"
                defaultValue={initial?.notes ?? ""}
                placeholder="Power of Attorney reference, estate restrictions, etc."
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
        {!isEdit ? (
          <Button
            type="button"
            variant="secondary"
            disabled={isBusy}
            onClick={() => router.back()}
          >
            Cancel
          </Button>
        ) : null}
        <Button type="submit" loading={isBusy}>
          {isRedirecting
            ? "Opening property..."
            : isBusy
              ? "Saving..."
              : isEdit
                ? "Save changes"
                : "Add property"}
        </Button>
      </div>
    </form>
  );
}
