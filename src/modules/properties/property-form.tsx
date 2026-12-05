"use client";

import { Info, WarningCircle } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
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
import { createPropertyAction } from "./actions";

const SINGLE_UNIT_TYPES = new Set([
  "DUPLEX",
  "BUNGALOW",
  "WAREHOUSE",
  "BARE_LAND",
]);

export function PropertyForm({
  clients,
  defaultClientId,
}: {
  clients: Array<{ id: string; fullName: string }>;
  defaultClientId?: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [propertyType, setPropertyType] = useState("BLOCK_OF_FLATS");
  const [error, setError] = useState<string | null>(null);
  const { isBusy, isRedirecting, acquire, markRedirecting, release } =
    useSubmitLock();

  const isSingleUnit = SINGLE_UNIT_TYPES.has(propertyType);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!acquire()) return;
    setError(null);

    const formData = new FormData(e.currentTarget);

    try {
      const res = await createPropertyAction(formData);

      if (!res.ok) {
        setError(res.error);
        release();
        return;
      }

      toast({
        title: "Property registered",
        description: isSingleUnit
          ? "A default Main Premises unit was created automatically."
          : "You can now add individual flats, shops, or offices.",
      });

      markRedirecting();
      if (res.data?.id) {
        router.push(`/properties/${res.data.id}`);
      } else {
        router.push("/properties");
      }
    } catch {
      setError("Network error while registering property. Please try again.");
      release();
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <fieldset
        disabled={isBusy}
        className={`space-y-5 transition-opacity ${isBusy ? "opacity-75" : ""}`}
      >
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
          <Select
            id="propertyType"
            name="propertyType"
            value={propertyType}
            onChange={(e) => setPropertyType(e.target.value)}
          >
            <option value="BLOCK_OF_FLATS">Block of flats (multi-unit)</option>
            <option value="COMMERCIAL_PLAZA">Commercial plaza (multi-unit)</option>
            <option value="DUPLEX">Duplex (single-unit)</option>
            <option value="BUNGALOW">Bungalow (single-unit)</option>
            <option value="WAREHOUSE">Warehouse (single-unit)</option>
            <option value="BARE_LAND">Bare land (single-unit)</option>
          </Select>
        </div>
      </div>

      {/* Contextual Single vs Multi-Unit Guidance & Conditional Rent Input */}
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
                placeholder="e.g. 5000000"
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
            className="flex items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3.5 py-2.5 text-xs text-[var(--ink-secondary)]"
          >
            <Info size={15} weight="regular" className="shrink-0 text-[var(--accent-chambers)]" />
            <span>
              Multi-unit asset — after saving, you&apos;ll define each flat,
              shop, or office wing on the property page.
            </span>
          </motion.div>
        )}
      </AnimatePresence>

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

      {/* Collapsible Title & Survey Metadata */}
      <CollapsibleSection
        title="Title instrument, survey plan & notes"
        description="C of O / Deed of Assignment details, registration particulars, and Power of Attorney notes."
        badge="Optional"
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
                placeholder="LS/D/LA2910"
              />
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="notes">Notes</FieldLabel>
            <Textarea
              id="notes"
              name="notes"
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

      <div className="flex items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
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
            ? "Opening property..."
            : isBusy
              ? "Saving..."
              : "Add property"}
        </Button>
      </div>
    </form>
  );
}
