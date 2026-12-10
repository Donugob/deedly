"use client";

import {
  ArrowLeft,
  ArrowRight,
  Bank,
  Buildings,
  Check,
  Scales,
  WarningCircle,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input, Select, Textarea } from "@/components/ui/input";
import { WizardStepTransition } from "@/components/ui/motion";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { createChamberAction } from "@/modules/chambers/actions";

const STEPS = [
  { id: 1 as const, title: "Identity", icon: Buildings },
  { id: 2 as const, title: "Defaults", icon: Scales },
  { id: 3 as const, title: "Rent account", icon: Bank },
];

interface OnboardingValues {
  name: string;
  email: string;
  phone: string;
  rcNumber: string;
  defaultCurrency: "NGN" | "USD" | "GBP" | "EUR";
  defaultCommissionPercent: string;
  address: string;
  letterheadHeader: string;
  bankName: string;
  bankAccountNumber: string;
  bankAccountName: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function OnboardingPage() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [error, setError] = useState<string | null>(null);
  const { isBusy, isRedirecting, acquire, markRedirecting, release } =
    useSubmitLock();

  const [values, setValues] = useState<OnboardingValues>({
    name: "",
    email: "",
    phone: "",
    rcNumber: "",
    defaultCurrency: "NGN",
    defaultCommissionPercent: "10",
    address: "",
    letterheadHeader: "",
    bankName: "",
    bankAccountNumber: "",
    bankAccountName: "",
  });

  function updateField<K extends keyof OnboardingValues>(
    key: K,
    value: OnboardingValues[K],
  ) {
    setValues((prev) => ({ ...prev, [key]: value }));
    if (error) setError(null);
  }

  function validateStep(current: 1 | 2 | 3): string | null {
    if (current === 1) {
      if (values.name.trim().length < 2) {
        return "Enter your chamber or law firm name (at least 2 characters).";
      }
      if (!EMAIL_RE.test(values.email.trim())) {
        return "Enter a valid official chamber email address.";
      }
    }
    if (current === 2) {
      const pct = Number(values.defaultCommissionPercent);
      if (Number.isNaN(pct) || pct < 0 || pct > 100) {
        return "Default management fee must be between 0% and 100%.";
      }
    }
    return null;
  }

  function goToStep(target: 1 | 2 | 3) {
    setDirection(target > step ? 1 : -1);
    setError(null);
    setStep(target);
  }

  function handleNext() {
    const err = validateStep(step);
    if (err) {
      setError(err);
      return;
    }
    goToStep(step === 1 ? 2 : 3);
  }

  function handleBack() {
    goToStep(step === 3 ? 2 : 1);
  }

  async function handleFinalSubmit(e: React.FormEvent) {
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
    formData.set("name", values.name.trim());
    formData.set("email", values.email.trim());
    formData.set("phone", values.phone.trim());
    formData.set("rcNumber", values.rcNumber.trim());
    formData.set("defaultCurrency", values.defaultCurrency);
    formData.set(
      "defaultCommissionPercent",
      values.defaultCommissionPercent.trim() || "10",
    );
    formData.set("address", values.address.trim());
    formData.set("letterheadHeader", values.letterheadHeader.trim());
    formData.set("letterheadFooter", "");
    formData.set("bankName", values.bankName.trim());
    formData.set("bankAccountNumber", values.bankAccountNumber.trim());
    formData.set("bankAccountName", values.bankAccountName.trim());

    try {
      const res = await createChamberAction(formData);
      if (res && !res.ok) {
        setError(res.error);
        release();
      } else {
        markRedirecting();
      }
    } catch (err) {
      const digest = (err as { digest?: string })?.digest;
      if (typeof digest === "string" && digest.startsWith("NEXT_REDIRECT")) {
        markRedirecting();
        throw err;
      }
      setError(
        err instanceof Error
          ? err.message
          : "Unable to create chamber workspace. Please try again.",
      );
      release();
    }
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display text-2xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)]">
          Set up your chamber
        </h1>
        <p className="mt-1 text-xs text-[var(--ink-secondary)]">
          Step {step} of {STEPS.length} — Used on your serialized rent receipts,
          statutory notices, and remittance statements.
        </p>

        {/* Animated Stepper */}
        <nav aria-label="Onboarding progress" className="mt-4">
          <div className="mb-2.5 h-1 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
            <motion.div
              className="h-full rounded-full bg-[var(--accent-chambers)]"
              initial={false}
              animate={{ width: `${(step / STEPS.length) * 100}%` }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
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
                    className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors ${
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
      </div>

      <form
        onSubmit={handleFinalSubmit}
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
        className="space-y-4"
      >
        <fieldset
          disabled={isBusy}
          className={`transition-opacity ${isBusy ? "opacity-75" : ""}`}
        >
        <WizardStepTransition stepKey={step} direction={direction}>
          {/* Step 1: Chamber Identity */}
          {step === 1 ? (
            <div className="space-y-4">
              <div>
                <FieldLabel htmlFor="name" required>
                  Chamber / firm name
                </FieldLabel>
                <Input
                  id="name"
                  name="name"
                  required
                  autoFocus
                  enterKeyHint="next"
                  value={values.name}
                  onChange={(e) => updateField("name", e.target.value)}
                  placeholder="Okafor & Associates Legal Practitioners"
                />
              </div>

              <div>
                <FieldLabel htmlFor="email" required>
                  Official chamber email
                </FieldLabel>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  required
                  enterKeyHint="next"
                  value={values.email}
                  onChange={(e) => updateField("email", e.target.value)}
                  placeholder="info@okaforlaw.ng"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <FieldLabel htmlFor="phone">Phone number</FieldLabel>
                  <Input
                    id="phone"
                    name="phone"
                    value={values.phone}
                    onChange={(e) => updateField("phone", e.target.value)}
                    placeholder="+234 803 000 0000"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="rcNumber">CAC / BN number</FieldLabel>
                  <Input
                    id="rcNumber"
                    name="rcNumber"
                    value={values.rcNumber}
                    onChange={(e) => updateField("rcNumber", e.target.value)}
                    placeholder="BN-1234567"
                  />
                </div>
              </div>
            </div>
          ) : null}

          {/* Step 2: Fiduciary Defaults & Letterhead */}
          {step === 2 ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <FieldLabel htmlFor="defaultCurrency">
                    Default currency
                  </FieldLabel>
                  <Select
                    id="defaultCurrency"
                    name="defaultCurrency"
                    autoFocus
                    value={values.defaultCurrency}
                    onChange={(e) =>
                      updateField(
                        "defaultCurrency",
                        e.target.value as OnboardingValues["defaultCurrency"],
                      )
                    }
                  >
                    <option value="NGN">NGN (Nigerian Naira)</option>
                    <option value="USD">USD (US Dollar)</option>
                    <option value="GBP">GBP (British Pound)</option>
                    <option value="EUR">EUR (Euro)</option>
                  </Select>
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
                    value={values.defaultCommissionPercent}
                    onChange={(e) =>
                      updateField("defaultCommissionPercent", e.target.value)
                    }
                    className="tabular-nums"
                  />
                </div>
              </div>

              <div>
                <FieldLabel
                  htmlFor="letterheadHeader"
                  hint="Appears directly under your firm name on PDF receipts & notices"
                >
                  Letterhead descriptor (optional)
                </FieldLabel>
                <Input
                  id="letterheadHeader"
                  name="letterheadHeader"
                  value={values.letterheadHeader}
                  onChange={(e) =>
                    updateField("letterheadHeader", e.target.value)
                  }
                  placeholder="Barristers, Solicitors & Property Consultants"
                />
              </div>

              <div>
                <FieldLabel htmlFor="address">Chamber office address</FieldLabel>
                <Textarea
                  id="address"
                  name="address"
                  value={values.address}
                  onChange={(e) => updateField("address", e.target.value)}
                  placeholder="14 Adeola Odeku Street, Victoria Island, Lagos"
                />
              </div>

              {/* Live Letterhead Preview */}
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3.5">
                <p className="text-[11px] font-medium text-[var(--ink-muted)]">
                  Live PDF letterhead preview
                </p>
                <div className="mt-2 border-b-[1.5px] border-[var(--accent-chambers)] pb-2">
                  <p className="font-display text-sm font-semibold text-[var(--accent-chambers)]">
                    {values.name.trim() || "Your Chamber Name"}
                  </p>
                  {values.letterheadHeader.trim() ? (
                    <p className="text-[11px] text-[var(--ink-secondary)]">
                      {values.letterheadHeader.trim()}
                    </p>
                  ) : null}
                  <p className="mt-0.5 truncate text-[10px] text-[var(--ink-muted)]">
                    {[values.address.trim(), values.phone.trim(), values.email.trim()]
                      .filter(Boolean)
                      .join(" · ") || "Address · Phone · Email"}
                  </p>
                </div>
                <div className="mt-0.5 h-[1.5px] w-full bg-[var(--accent-brass)]/70" />
              </div>
            </div>
          ) : null}

          {/* Step 3: Rent Collection Account & Review */}
          {step === 3 ? (
            <div className="space-y-4">
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
                  Rent collection account (optional)
                </h2>
                <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                  Enter the bank account where tenants should transfer rent
                  (often your firm&apos;s dedicated client trust account).
                  Deedly prints these details on rent reminder emails so tenants
                  know where to pay — we never connect to or debit your bank.
                  You can skip this and add it anytime in Chamber settings.
                </p>
              </div>

              <div>
                <FieldLabel htmlFor="bankName">Bank name</FieldLabel>
                <Input
                  id="bankName"
                  name="bankName"
                  autoFocus
                  value={values.bankName}
                  onChange={(e) => updateField("bankName", e.target.value)}
                  placeholder="GTBank / Zenith / Access Bank"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <FieldLabel htmlFor="bankAccountNumber">
                    Account number
                  </FieldLabel>
                  <Input
                    id="bankAccountNumber"
                    name="bankAccountNumber"
                    value={values.bankAccountNumber}
                    onChange={(e) =>
                      updateField("bankAccountNumber", e.target.value)
                    }
                    placeholder="0123456789"
                    className="font-mono tabular-nums"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="bankAccountName">
                    Account name
                  </FieldLabel>
                  <Input
                    id="bankAccountName"
                    name="bankAccountName"
                    value={values.bankAccountName}
                    onChange={(e) =>
                      updateField("bankAccountName", e.target.value)
                    }
                    placeholder="Okafor & Associates Client Account"
                  />
                </div>
              </div>

              {/* Compact Review Card */}
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3.5 text-xs">
                <p className="font-semibold text-[var(--ink-primary)]">
                  Workspace summary
                </p>
                <dl className="mt-2 space-y-1.5 text-[var(--ink-secondary)]">
                  <div className="flex justify-between gap-2">
                    <dt>Chamber</dt>
                    <dd className="truncate font-medium text-[var(--ink-primary)]">
                      {values.name}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt>Official email</dt>
                    <dd className="truncate font-medium text-[var(--ink-primary)]">
                      {values.email}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt>Currency &amp; fee</dt>
                    <dd className="tabular-nums font-medium text-[var(--ink-primary)]">
                      {values.defaultCurrency} ·{" "}
                      {values.defaultCommissionPercent || "10"}%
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
              className="flex items-start gap-2 rounded-lg border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-3 py-2.5 text-xs font-medium text-[var(--status-overdue-fg)]"
            >
              <WarningCircle size={15} weight="fill" className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {/* Wizard Navigation Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-4">
          {step > 1 ? (
            <Button
              type="button"
              variant="secondary"
              onClick={handleBack}
              disabled={isBusy}
            >
              <ArrowLeft size={15} weight="regular" />
              Back
            </Button>
          ) : (
            <span />
          )}

          {step < 3 ? (
            <Button
              key="wizard-next"
              type="button"
              onClick={(e) => {
                e.preventDefault();
                handleNext();
              }}
              disabled={isBusy}
            >
              Continue
              <ArrowRight size={15} weight="regular" />
            </Button>
          ) : (
            <Button key="wizard-submit" type="submit" loading={isBusy}>
              {isRedirecting
                ? "Opening workspace..."
                : isBusy
                  ? "Creating chamber..."
                  : "Create chamber workspace"}
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}
