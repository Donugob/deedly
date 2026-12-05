"use client";

import {
  ArrowLeft,
  ArrowRight,
  Check,
  Coins,
  Key,
  Scales,
  User,
  WarningCircle,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CurrencyInput, FieldLabel, Input, Select } from "@/components/ui/input";
import {
  CollapsibleSection,
  FIDUCIARY_EASE,
  WizardStepTransition,
} from "@/components/ui/motion";
import { useToast } from "@/components/ui/toast";
import {
  getDefaultStatutoryNoticeRule,
  todayIsoUtc,
  type TenancyType,
} from "@/lib/dates";
import { formatMinorUnits, parseMajorToMinor } from "@/lib/money";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { assignTenancyAction } from "./actions";

export interface VacantUnitOption {
  id: string;
  unitLabel: string;
  propertyTitle: string;
  propertyState: string;
  currency: string;
  targetAnnualRentMajor: string;
}

const STEPS = [
  { id: 1 as const, title: "Lease terms", icon: Key },
  { id: 2 as const, title: "Tenant & KYC", icon: User },
  { id: 3 as const, title: "Letting charges", icon: Coins },
];

export function AssignTenancyForm({
  vacantUnits,
  defaultUnitId,
}: {
  vacantUnits: VacantUnitOption[];
  defaultUnitId?: string;
}) {
  const router = useRouter();
  const { toast } = useToast();

  const initialUnit =
    vacantUnits.find((u) => u.id === defaultUnitId) ?? vacantUnits[0];

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [error, setError] = useState<string | null>(null);
  const { isBusy, isRedirecting, acquire, markRedirecting, release } =
    useSubmitLock();

  // Controlled state across all 3 wizard steps
  const [unitId, setUnitId] = useState(initialUnit?.id ?? "");
  const [tenancyType, setTenancyType] = useState<TenancyType>("YEARLY");
  const [agreedRent, setAgreedRent] = useState(
    initialUnit?.targetAnnualRentMajor ?? "",
  );
  const [startDate, setStartDate] = useState(() => todayIsoUtc());
  const [customEndDate, setCustomEndDate] = useState("");
  const [nextRentReviewDate, setNextRentReviewDate] = useState("");

  const [tenantFullName, setTenantFullName] = useState("");
  const [tenantPhone, setTenantPhone] = useState("");
  const [tenantWhatsapp, setTenantWhatsapp] = useState("");
  const [tenantEmail, setTenantEmail] = useState("");
  const [occupationOrBusiness, setOccupationOrBusiness] = useState("");
  const [guarantorName, setGuarantorName] = useState("");
  const [guarantorPhone, setGuarantorPhone] = useState("");
  const [idType, setIdType] = useState("");
  const [idNumber, setIdNumber] = useState("");

  const [cautionDeposit, setCautionDeposit] = useState("");
  const [cautionDepositCollected, setCautionDepositCollected] = useState(false);
  const [serviceCharge, setServiceCharge] = useState("");
  const [serviceChargeCollected, setServiceChargeCollected] = useState(false);
  const [agencyFee, setAgencyFee] = useState("");
  const [legalFee, setLegalFee] = useState("");

  const selectedUnit =
    vacantUnits.find((u) => u.id === unitId) ?? initialUnit;
  const currency = selectedUnit?.currency ?? "NGN";
  const noticePreview = getDefaultStatutoryNoticeRule(
    tenancyType,
    selectedUnit?.propertyState ?? "Lagos",
  );

  function goToStep(target: 1 | 2 | 3) {
    setDirection(target > step ? 1 : -1);
    setError(null);
    setStep(target);
  }

  function validateStep(current: 1 | 2 | 3): string | null {
    if (current === 1) {
      if (!unitId) return "Select a vacant unit to assign.";
      try {
        const minor = parseMajorToMinor(agreedRent);
        if (minor <= 0n) return "Agreed rent must be greater than zero.";
      } catch {
        return "Enter a valid agreed rent amount.";
      }
      if (!startDate) return "Lease start date is required.";
      if (tenancyType === "FIXED_TERM" && !customEndDate) {
        return "Fixed-term leases require an explicit expiration date.";
      }
    }
    if (current === 2) {
      if (tenantFullName.trim().length < 2) {
        return "Enter the tenant's full name.";
      }
      if (tenantPhone.trim().length < 5) {
        return "Enter a valid tenant phone number.";
      }
    }
    return null;
  }

  function handleNext() {
    const err = validateStep(step);
    if (err) {
      setError(err);
      return;
    }
    goToStep(step === 1 ? 2 : 3);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (step !== 3) {
      handleNext();
      return;
    }

    const err1 = validateStep(1);
    if (err1) {
      goToStep(1);
      setError(err1);
      return;
    }
    const err2 = validateStep(2);
    if (err2) {
      goToStep(2);
      setError(err2);
      return;
    }

    if (!acquire()) return;
    setError(null);

    const formData = new FormData();
    formData.set("unitId", unitId);
    formData.set("tenancyType", tenancyType);
    formData.set("agreedRent", agreedRent);
    formData.set("startDate", startDate);
    formData.set("customEndDate", customEndDate);
    formData.set("nextRentReviewDate", nextRentReviewDate);
    formData.set("tenantFullName", tenantFullName.trim());
    formData.set("tenantPhone", tenantPhone.trim());
    formData.set("tenantWhatsapp", tenantWhatsapp.trim());
    formData.set("tenantEmail", tenantEmail.trim());
    formData.set("occupationOrBusiness", occupationOrBusiness.trim());
    formData.set("guarantorName", guarantorName.trim());
    formData.set("guarantorPhone", guarantorPhone.trim());
    formData.set("idType", idType);
    formData.set("idNumber", idNumber.trim());
    formData.set("cautionDeposit", cautionDeposit);
    if (cautionDepositCollected) formData.set("cautionDepositCollected", "on");
    formData.set("serviceCharge", serviceCharge);
    if (serviceChargeCollected) formData.set("serviceChargeCollected", "on");
    formData.set("agencyFee", agencyFee);
    formData.set("legalFee", legalFee);

    try {
      const res = await assignTenancyAction(formData);

      if (!res.ok) {
        setError(res.error);
        release();
        return;
      }

      toast({
        title: "Tenancy assigned",
        description: `${tenantFullName.trim()} is now active in ${selectedUnit?.unitLabel ?? "unit"}.`,
      });

      markRedirecting();
      if (res.data?.tenancyId) {
        router.push(`/tenancies/${res.data.tenancyId}`);
      } else {
        router.push("/tenancies");
      }
    } catch {
      setError("Network error while assigning tenancy. Please try again.");
      release();
    }
  }

  let formattedRentSummary = "—";
  try {
    if (agreedRent.trim()) {
      formattedRentSummary = formatMinorUnits(
        parseMajorToMinor(agreedRent),
        currency,
      );
    }
  } catch {
    // ignore
  }

  return (
    <form
      onSubmit={handleSubmit}
      onKeyDown={(e) => {
        if (
          e.key === "Enter" &&
          step < 3 &&
          e.target instanceof HTMLInputElement
        ) {
          e.preventDefault();
          handleNext();
        }
      }}
      className="space-y-6"
    >
      {/* Animated 3-Step Progress Tracker */}
      <nav aria-label="Assign tenancy steps">
        <div className="mb-3 h-1 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
          <motion.div
            className="h-full rounded-full bg-[var(--accent-chambers)]"
            initial={false}
            animate={{ width: `${(step / STEPS.length) * 100}%` }}
            transition={{ duration: 0.25, ease: FIDUCIARY_EASE }}
          />
        </div>
        <ol className="grid grid-cols-3 gap-2">
          {STEPS.map((item) => {
            const Icon = item.icon;
            const isComplete = step > item.id;
            const isActive = step === item.id;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  aria-current={isActive ? "step" : undefined}
                  onClick={() => {
                    if (item.id < step) goToStep(item.id);
                  }}
                  disabled={item.id > step || isBusy}
                  className={`flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                    isActive
                      ? "border-[var(--accent-chambers)] bg-[var(--accent-chambers-soft)] text-[var(--accent-chambers)]"
                      : isComplete
                        ? "cursor-pointer border-[var(--status-active-border)] bg-[var(--status-active-bg)] text-[var(--status-active-fg)] hover:opacity-90"
                        : "border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-[var(--ink-muted)]"
                  }`}
                >
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current text-[10px]">
                    {isComplete ? (
                      <Check size={11} weight="bold" />
                    ) : (
                      <Icon size={12} weight="regular" />
                    )}
                  </span>
                  <span className="truncate">{item.title}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <fieldset
        disabled={isBusy}
        className={`transition-opacity ${isBusy ? "opacity-75" : ""}`}
      >
      <WizardStepTransition stepKey={step} direction={direction}>
        {/* STEP 1: Unit & Lease Terms */}
        {step === 1 ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="unitId" required>
                  Vacant unit
                </FieldLabel>
                <Select
                  id="unitId"
                  required
                  value={unitId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setUnitId(nextId);
                    const nextUnit = vacantUnits.find((u) => u.id === nextId);
                    if (nextUnit?.targetAnnualRentMajor && !agreedRent) {
                      setAgreedRent(nextUnit.targetAnnualRentMajor);
                    }
                  }}
                >
                  {vacantUnits.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.propertyTitle} — {u.unitLabel} ({u.propertyState})
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="tenancyType" required>
                  Tenancy nature
                </FieldLabel>
                <Select
                  id="tenancyType"
                  value={tenancyType}
                  onChange={(e) => setTenancyType(e.target.value as TenancyType)}
                >
                  <option value="YEARLY">Yearly tenancy</option>
                  <option value="HALF_YEARLY">Half-yearly tenancy</option>
                  <option value="QUARTERLY">Quarterly tenancy</option>
                  <option value="MONTHLY">Monthly tenancy</option>
                  <option value="WEEKLY">Weekly tenancy</option>
                  <option value="FIXED_TERM">Fixed-term lease</option>
                </Select>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-lg border border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)] px-3.5 py-2.5 text-xs text-[var(--ink-primary)]">
              <Scales
                size={16}
                weight="regular"
                className="mt-0.5 shrink-0 text-[var(--accent-brass)]"
              />
              <div>
                <span className="font-semibold">
                  Statutory notice rule ({selectedUnit?.propertyState ?? "Lagos"}):{" "}
                </span>
                <span className="text-[var(--ink-secondary)]">
                  {noticePreview.requiresNoticeToQuit
                    ? `${noticePreview.noticePeriodValue} ${noticePreview.noticePeriodUnit?.toLowerCase()} Notice to Quit${noticePreview.anniversaryRuleApplies ? " (anniversary-eve rule applies)" : " (Lagos rolling clear-period rule)"}`
                    : "Fixed-term expires by effluxion of time — no Notice to Quit required; 7-Day Notice of Owner's Intention applies."}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <FieldLabel htmlFor="agreedRent" required>
                  Agreed rent ({currency})
                </FieldLabel>
                <CurrencyInput
                  id="agreedRent"
                  currency={currency}
                  required
                  value={agreedRent}
                  onChange={(e) => setAgreedRent(e.target.value)}
                  placeholder="3500000"
                />
              </div>
              <div>
                <FieldLabel htmlFor="startDate" required>
                  Lease start date
                </FieldLabel>
                <Input
                  id="startDate"
                  type="date"
                  required
                  className="tabular-nums"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              {tenancyType === "FIXED_TERM" ? (
                <div>
                  <FieldLabel htmlFor="customEndDate" required>
                    Fixed-term expiration
                  </FieldLabel>
                  <Input
                    id="customEndDate"
                    type="date"
                    required
                    className="tabular-nums"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                  />
                </div>
              ) : (
                <div>
                  <FieldLabel htmlFor="nextRentReviewDate">
                    Next rent review (optional)
                  </FieldLabel>
                  <Input
                    id="nextRentReviewDate"
                    type="date"
                    className="tabular-nums"
                    value={nextRentReviewDate}
                    onChange={(e) => setNextRentReviewDate(e.target.value)}
                  />
                </div>
              )}
            </div>
          </div>
        ) : null}

        {/* STEP 2: Tenant & KYC */}
        {step === 2 ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="tenantFullName" required>
                  Tenant full name
                </FieldLabel>
                <Input
                  id="tenantFullName"
                  required
                  autoFocus
                  value={tenantFullName}
                  onChange={(e) => setTenantFullName(e.target.value)}
                  placeholder="Mr. Tunde Balogun"
                />
              </div>
              <div>
                <FieldLabel htmlFor="tenantPhone" required>
                  Primary phone
                </FieldLabel>
                <Input
                  id="tenantPhone"
                  required
                  value={tenantPhone}
                  onChange={(e) => setTenantPhone(e.target.value)}
                  placeholder="+234 803 000 0000"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <FieldLabel htmlFor="tenantWhatsapp">WhatsApp number</FieldLabel>
                <Input
                  id="tenantWhatsapp"
                  value={tenantWhatsapp}
                  onChange={(e) => setTenantWhatsapp(e.target.value)}
                  placeholder="Defaults to primary"
                />
              </div>
              <div>
                <FieldLabel htmlFor="tenantEmail">Email address</FieldLabel>
                <Input
                  id="tenantEmail"
                  type="email"
                  value={tenantEmail}
                  onChange={(e) => setTenantEmail(e.target.value)}
                  placeholder="tenant@example.ng"
                />
              </div>
              <div>
                <FieldLabel htmlFor="occupationOrBusiness">
                  Occupation / business
                </FieldLabel>
                <Input
                  id="occupationOrBusiness"
                  value={occupationOrBusiness}
                  onChange={(e) => setOccupationOrBusiness(e.target.value)}
                  placeholder="Chartered Accountant"
                />
              </div>
            </div>

            <CollapsibleSection
              title="Guarantor & NDPA identity verification"
              description="Optional KYC records — ID numbers are automatically masked in standard chamber views."
              badge="Optional"
              defaultOpen={Boolean(guarantorName || idType || idNumber)}
            >
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <FieldLabel htmlFor="guarantorName">
                      Guarantor name
                    </FieldLabel>
                    <Input
                      id="guarantorName"
                      value={guarantorName}
                      onChange={(e) => setGuarantorName(e.target.value)}
                      placeholder="Full name of guarantor"
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor="guarantorPhone">
                      Guarantor phone
                    </FieldLabel>
                    <Input
                      id="guarantorPhone"
                      value={guarantorPhone}
                      onChange={(e) => setGuarantorPhone(e.target.value)}
                      placeholder="+234..."
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <FieldLabel htmlFor="idType">ID document type</FieldLabel>
                    <Select
                      id="idType"
                      value={idType}
                      onChange={(e) => setIdType(e.target.value)}
                    >
                      <option value="">Not recorded</option>
                      <option value="NIN">NIN</option>
                      <option value="INTL_PASSPORT">
                        International Passport
                      </option>
                      <option value="DRIVERS_LICENSE">
                        Driver&apos;s License
                      </option>
                      <option value="VOTERS_CARD">Voter&apos;s Card</option>
                    </Select>
                  </div>
                  <div>
                    <FieldLabel htmlFor="idNumber">ID number</FieldLabel>
                    <Input
                      id="idNumber"
                      value={idNumber}
                      onChange={(e) => setIdNumber(e.target.value)}
                      placeholder="Masked on standard views"
                    />
                  </div>
                </div>
              </div>
            </CollapsibleSection>
          </div>
        ) : null}

        {/* STEP 3: Optional Initial Letting Charges & Summary */}
        {step === 3 ? (
          <div className="space-y-5">
            <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
              Optional — every letting charge below is ring-fenced into its own
              fiduciary ledger bucket (Caution Deposit, Service Charge, or
              Chamber Revenue) so it never mixes with Landlord Trust rent.
            </p>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="cautionDeposit">
                  Caution deposit (tenant trust)
                </FieldLabel>
                <CurrencyInput
                  id="cautionDeposit"
                  currency={currency}
                  value={cautionDeposit}
                  onChange={(e) => setCautionDeposit(e.target.value)}
                  placeholder="e.g. 300000"
                />
                <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs text-[var(--ink-secondary)]">
                  <input
                    type="checkbox"
                    checked={cautionDepositCollected}
                    onChange={(e) =>
                      setCautionDepositCollected(e.target.checked)
                    }
                    className="h-4 w-4 rounded accent-[var(--accent-chambers)]"
                  />
                  <span>Record caution deposit as collected now</span>
                </label>
              </div>
              <div>
                <FieldLabel htmlFor="serviceCharge">
                  Service charge (facility pool)
                </FieldLabel>
                <CurrencyInput
                  id="serviceCharge"
                  currency={currency}
                  value={serviceCharge}
                  onChange={(e) => setServiceCharge(e.target.value)}
                  placeholder="e.g. 500000"
                />
                <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs text-[var(--ink-secondary)]">
                  <input
                    type="checkbox"
                    checked={serviceChargeCollected}
                    onChange={(e) =>
                      setServiceChargeCollected(e.target.checked)
                    }
                    className="h-4 w-4 rounded accent-[var(--accent-chambers)]"
                  />
                  <span>Record service charge as collected now</span>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="agencyFee">
                  Initial agency fee (chamber revenue)
                </FieldLabel>
                <CurrencyInput
                  id="agencyFee"
                  currency={currency}
                  value={agencyFee}
                  onChange={(e) => setAgencyFee(e.target.value)}
                  placeholder="Optional"
                />
              </div>
              <div>
                <FieldLabel htmlFor="legalFee">
                  Legal / agreement fee (chamber revenue)
                </FieldLabel>
                <CurrencyInput
                  id="legalFee"
                  currency={currency}
                  value={legalFee}
                  onChange={(e) => setLegalFee(e.target.value)}
                  placeholder="Optional"
                />
              </div>
            </div>

            {/* Lease Summary Box */}
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-4 text-xs">
              <p className="font-semibold text-[var(--ink-primary)]">
                Tenancy assignment summary
              </p>
              <dl className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
                <div>
                  <dt className="text-[var(--ink-muted)]">Premises</dt>
                  <dd className="font-medium text-[var(--ink-primary)]">
                    {selectedUnit?.unitLabel}, {selectedUnit?.propertyTitle}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--ink-muted)]">Tenant</dt>
                  <dd className="font-medium text-[var(--ink-primary)]">
                    {tenantFullName} ({tenantPhone})
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--ink-muted)]">Agreed rent</dt>
                  <dd className="tabular-nums font-semibold text-[var(--accent-chambers)]">
                    {formattedRentSummary} · {tenancyType.replaceAll("_", " ")}
                  </dd>
                </div>
                <div>
                  <dt className="text-[var(--ink-muted)]">Commencement</dt>
                  <dd className="tabular-nums font-medium text-[var(--ink-primary)]">
                    {startDate}
                    {customEndDate ? ` to ${customEndDate}` : ""}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        ) : null}
      </WizardStepTransition>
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

      {/* Wizard Navigation */}
      <div className="flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-4">
        {step > 1 ? (
          <Button
            type="button"
            variant="secondary"
            disabled={isBusy}
            onClick={() => goToStep(step === 3 ? 2 : 1)}
          >
            <ArrowLeft size={15} weight="regular" />
            Back
          </Button>
        ) : (
          <Button
            type="button"
            variant="secondary"
            disabled={isBusy}
            onClick={() => router.back()}
          >
            Cancel
          </Button>
        )}

        {step < 3 ? (
          <Button
            key="wizard-next"
            type="button"
            disabled={isBusy}
            onClick={(e) => {
              e.preventDefault();
              handleNext();
            }}
          >
            Continue
            <ArrowRight size={15} weight="regular" />
          </Button>
        ) : (
          <Button key="wizard-submit" type="submit" loading={isBusy}>
            {isRedirecting
              ? "Opening tenancy file..."
              : isBusy
                ? "Assigning..."
                : "Assign tenant and open cycle"}
          </Button>
        )}
      </div>
    </form>
  );
}
