"use client";

import {
  ArrowSquareOut,
  GithubLogo,
  Heart,
  LockSimple,
  WarningCircle,
  WhatsappLogo,
} from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input } from "@/components/ui/input";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { resolvePublicAppUrl } from "@/lib/app-url";
import {
  formatSupportDisplayAmount,
  SUPPORT_CURRENCIES,
  SUPPORT_LIMITS,
  type SupportCurrency,
  validateSupportAmount,
} from "@/lib/bachs";

export const OPEN_SUPPORT_EVENT = "deedly:open-support";

export function dispatchOpenSupportModal() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(OPEN_SUPPORT_EVENT));
  }
}

function buildColleagueShareUrl(origin: string): string {
  const base =
    "I've been using Deedly — a free, open-source property & tenancy ledger built for Nigerian legal chambers (rent receipts, statutory notices, client remittances, and document vault).";
  const msg = origin ? `${base} Worth checking out: ${origin}` : base;
  return `https://wa.me/?text=${encodeURIComponent(msg)}`;
}

export function SupportDeedlySheet({
  open,
  onClose,
  bachsEnabled,
  fallbackSupportUrl,
  returnTo = "dashboard",
}: {
  open: boolean;
  onClose: () => void;
  bachsEnabled: boolean;
  fallbackSupportUrl: string | null;
  returnTo?: "dashboard" | "landing";
}) {
  const [currency, setCurrency] = useState<SupportCurrency>("NGN");
  const [amountInput, setAmountInput] = useState<string>(
    String(SUPPORT_LIMITS.NGN.defaultAmount),
  );
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shareOrigin, setShareOrigin] = useState<string>(() =>
    resolvePublicAppUrl(),
  );

  useEffect(() => {
    if (!shareOrigin || shareOrigin.includes("localhost")) {
      setShareOrigin(window.location.origin);
    }
  }, [shareOrigin]);

  const cfg = SUPPORT_LIMITS[currency];
  const parsedAmount = Number(amountInput.replace(/,/g, "").trim());
  const validation = validateSupportAmount(currency, parsedAmount);

  function handleCurrencyChange(next: SupportCurrency) {
    setCurrency(next);
    setAmountInput(String(SUPPORT_LIMITS[next].defaultAmount));
    setError(null);
  }

  function handleSelectPreset(value: number) {
    setAmountInput(String(value));
    setError(null);
  }

  async function handleCheckout(e?: React.FormEvent) {
    e?.preventDefault();
    if (!validation.ok) {
      setError(validation.error);
      return;
    }
    if (submitting) return;

    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/support/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currency,
          amount: parsedAmount,
          note: note.trim() || undefined,
          returnTo,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        checkoutUrl?: string;
        error?: string;
      } | null;

      if (!res.ok || !data?.ok || !data.checkoutUrl) {
        setError(
          data?.error ||
            "Unable to start checkout right now. Please try again.",
        );
        setSubmitting(false);
        return;
      }

      window.location.assign(data.checkoutUrl);
    } catch {
      setError("Network error while connecting to checkout. Please try again.");
      setSubmitting(false);
    }
  }

  const ctaLabel = submitting
    ? "Opening secure checkout..."
    : validation.ok
      ? `Support with ${formatSupportDisplayAmount(parsedAmount, currency)}`
      : "Enter a valid amount";

  return (
    <ResponsiveSheet
      open={open}
      onClose={() => {
        if (!submitting) onClose();
      }}
      size="md"
      title="Support Deedly"
      description="Free & open-source software for Nigerian legal chambers"
      dismissible={!submitting}
      headerPrefix={
        <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)] text-[var(--accent-brass)]">
          <Heart size={16} weight="duotone" />
        </span>
      }
      footer={
        bachsEnabled ? (
          <div className="space-y-2">
            <Button
              type="submit"
              form="deedly-support-form"
              size="lg"
              loading={submitting}
              disabled={!validation.ok || submitting}
              className="w-full"
            >
              <Heart size={16} weight="regular" />
              <span>{ctaLabel}</span>
            </Button>
            <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-[var(--ink-muted)]">
              <LockSimple size={12} weight="regular" />
              <span>
                Secure checkout via Bachs — Nigerian bank transfers, cards &amp;
                international payments
              </span>
            </p>
          </div>
        ) : fallbackSupportUrl ? (
          <a
            href={fallbackSupportUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent-chambers)] px-5 text-sm font-medium text-white transition-colors hover:bg-[var(--accent-chambers-hover)]"
          >
            <span>Continue to support checkout</span>
            <ArrowSquareOut size={15} weight="regular" />
          </a>
        ) : undefined
      }
    >
      <div className="space-y-5">
        <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
          Deedly is free and open source under the MIT License — with no unit
          limits or seat paywalls. Voluntary contributions help cover server
          hosting, database backups, email delivery, and ongoing maintenance.
        </p>

        {bachsEnabled ? (
          <form
            id="deedly-support-form"
            onSubmit={handleCheckout}
            className="space-y-4"
          >
            {/* Currency Segmented Toggle */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--ink-secondary)]">
                Choose amount
              </span>
              <div
                role="radiogroup"
                aria-label="Contribution currency"
                className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-0.5 text-xs"
              >
                {SUPPORT_CURRENCIES.map((cur) => {
                  const active = currency === cur;
                  return (
                    <button
                      key={cur}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      disabled={submitting}
                      onClick={() => handleCurrencyChange(cur)}
                      className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors ${
                        active
                          ? "bg-[var(--surface-ledger)] text-[var(--ink-primary)] shadow-[var(--shadow-card)]"
                          : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                      }`}
                    >
                      {cur === "NGN" ? "NGN (₦)" : "USD ($)"}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Clean Numeric Quick-Pick Chips */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {cfg.presets.map((preset) => {
                const isSelected =
                  Number.isFinite(parsedAmount) && parsedAmount === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    disabled={submitting}
                    onClick={() => handleSelectPreset(preset)}
                    className={`cursor-pointer rounded-xl border px-3 py-2.5 text-center text-sm font-semibold tabular-nums transition-colors ${
                      isSelected
                        ? "border-[var(--accent-chambers)] bg-[var(--accent-chambers-soft)] text-[var(--accent-chambers)]"
                        : "border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-[var(--ink-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]"
                    }`}
                  >
                    {formatSupportDisplayAmount(preset, currency)}
                  </button>
                );
              })}
            </div>

            {/* Custom Amount Input */}
            <div>
              <FieldLabel htmlFor="support-custom-amount">
                Or enter any amount ({currency})
              </FieldLabel>
              <div className="relative">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm font-semibold text-[var(--ink-secondary)]"
                >
                  {cfg.symbol}
                </span>
                <Input
                  id="support-custom-amount"
                  type="text"
                  inputMode="decimal"
                  disabled={submitting}
                  value={amountInput}
                  onChange={(e) => {
                    const cleaned = e.target.value.replace(/[^0-9.,]/g, "");
                    setAmountInput(cleaned);
                    if (error) setError(null);
                  }}
                  placeholder={String(cfg.defaultAmount)}
                  className="pl-8 font-mono tabular-nums"
                />
              </div>
              <p className="mt-1 text-[11px] text-[var(--ink-muted)]">
                Minimum{" "}
                {formatSupportDisplayAmount(cfg.min, currency)} to ensure all
                payment methods are available at checkout.
              </p>
            </div>

            {/* Optional Note */}
            <div>
              <FieldLabel htmlFor="support-note">
                Short note or chamber name (optional)
              </FieldLabel>
              <Input
                id="support-note"
                type="text"
                maxLength={160}
                disabled={submitting}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g., Keep up the great work — Okafor & Associates"
              />
            </div>

            {error ? (
              <div className="flex items-start gap-2 rounded-lg border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-3 py-2.5 text-xs font-medium text-[var(--status-overdue-fg)]">
                <WarningCircle
                  size={15}
                  weight="fill"
                  className="mt-0.5 shrink-0"
                />
                <span>{error}</span>
              </div>
            ) : null}
          </form>
        ) : !fallbackSupportUrl ? (
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-4 py-3 text-xs leading-relaxed text-[var(--ink-secondary)]">
            Online contributions via Bachs are being enabled shortly — in the
            meantime, sharing Deedly with a colleague or starring the project on
            GitHub helps tremendously.
          </div>
        ) : null}

        {/* Zero-Guilt Free Support Options */}
        <div className="border-t border-[var(--border-hairline)] pt-4">
          <p className="text-[11px] font-medium text-[var(--ink-muted)]">
            Other ways to help for free
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <a
              href={buildColleagueShareUrl(shareOrigin)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
            >
              <WhatsappLogo
                size={15}
                weight="regular"
                className="text-[#1D8F4E]"
              />
              <span>Share with a colleague</span>
            </a>
            <a
              href="https://github.com/Donugob/deedly"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
            >
              <GithubLogo size={15} weight="regular" />
              <span>Star on GitHub</span>
            </a>
          </div>
        </div>
      </div>
    </ResponsiveSheet>
  );
}

/**
 * Lightweight trigger button.
 * - Inside the dashboard (`standalone={false}`), dispatches the shared AppShell event.
 * - On public pages (`standalone={true}`), renders its own SupportDeedlySheet.
 */
export function SupportTriggerButton({
  label = "Support Deedly",
  standalone = false,
  bachsEnabled = false,
  fallbackSupportUrl = null,
  returnTo = "dashboard",
  variant = "secondary",
  className,
}: {
  label?: string;
  standalone?: boolean;
  bachsEnabled?: boolean;
  fallbackSupportUrl?: string | null;
  returnTo?: "dashboard" | "landing";
  variant?: "secondary" | "inverted" | "link";
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  function handleClick() {
    if (standalone) {
      setOpen(true);
    } else {
      dispatchOpenSupportModal();
    }
  }

  const buttonClasses =
    variant === "inverted"
      ? "inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-white/20 bg-white/8 px-4 text-sm font-medium text-white transition-colors hover:bg-white/14"
      : variant === "link"
        ? "cursor-pointer hover:text-[var(--accent-chambers)] hover:underline"
        : "inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3.5 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-subtle)]";

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={className ? `${buttonClasses} ${className}` : buttonClasses}
      >
        {variant !== "link" ? (
          <Heart
            size={variant === "inverted" ? 16 : 14}
            weight="duotone"
            className={
              variant === "inverted"
                ? "text-[#E2BC6B]"
                : "text-[var(--accent-brass)]"
            }
          />
        ) : null}
        <span>{label}</span>
      </button>

      {standalone ? (
        <SupportDeedlySheet
          open={open}
          onClose={() => setOpen(false)}
          bachsEnabled={bachsEnabled}
          fallbackSupportUrl={fallbackSupportUrl}
          returnTo={returnTo}
        />
      ) : null}
    </>
  );
}
