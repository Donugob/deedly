"use client";

import { Eye, EyeSlash } from "@phosphor-icons/react";
import {
  useState,
  type ComponentProps,
  type InputHTMLAttributes,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { formatMinorUnits, parseMajorToMinor } from "@/lib/money";
import { cn } from "@/lib/utils";

const fieldBase =
  "deedly-field w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-ledger)] px-3 py-2 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] transition-colors duration-150 hover:border-[#9eb0a7] focus:border-[var(--accent-chambers)] focus:outline-none focus:ring-3 focus:ring-[var(--accent-chambers)]/12 disabled:cursor-not-allowed disabled:bg-[var(--surface-subtle)] disabled:text-[var(--ink-muted)]";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(fieldBase, "h-10", className)} {...props} />;
}

export function Select({
  className,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn(fieldBase, "h-10", className)} {...props} />;
}

export function Textarea({
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea className={cn(fieldBase, "min-h-22 leading-relaxed", className)} {...props} />
  );
}

export function FieldLabel({
  htmlFor,
  children,
  required,
  hint,
}: {
  htmlFor?: string;
  children: React.ReactNode;
  required?: boolean;
  hint?: string;
}) {
  return (
    <div className="mb-1.5">
      <label
        htmlFor={htmlFor}
        className="block text-xs font-medium text-[var(--ink-secondary)]"
      >
        {children}
        {required ? (
          <span className="ml-0.5 text-[var(--status-overdue-fg)]">*</span>
        ) : null}
      </label>
      {hint ? (
        <p className="mt-0.5 text-[11px] leading-snug text-[var(--ink-muted)]">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  NGN: "₦",
  USD: "$",
  GBP: "£",
  EUR: "€",
};

/**
 * Money input that prefixes the currency symbol and displays a live formatted
 * readout (e.g. typing 3500000 displays "₦3,500,000.00") so users never miscount zeroes.
 */
export function CurrencyInput({
  currency = "NGN",
  className,
  value,
  defaultValue,
  onChange,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { currency?: string }) {
  const isControlled = value !== undefined;
  const [internalVal, setInternalVal] = useState(
    String(defaultValue ?? ""),
  );
  const currentVal = isControlled ? String(value ?? "") : internalVal;
  const code = currency.trim().toUpperCase() || "NGN";
  const symbol = CURRENCY_SYMBOLS[code] ?? code;

  let formattedPreview: string | null = null;
  if (currentVal.trim()) {
    try {
      const minor = parseMajorToMinor(currentVal);
      if (minor > 0n) {
        formattedPreview = formatMinorUnits(minor, code);
      }
    } catch {
      // ignore while typing partial decimal
    }
  }

  return (
    <div>
      <div className="relative">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 flex w-9 items-center justify-center rounded-l-lg border-r border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-xs font-semibold text-[var(--ink-secondary)]"
        >
          {symbol}
        </span>
        <input
          type="text"
          inputMode="decimal"
          value={isControlled ? value : internalVal}
          onChange={(e) => {
            if (!isControlled) setInternalVal(e.target.value);
            onChange?.(e);
          }}
          className={cn(fieldBase, "h-10 pl-11 tabular-nums", className)}
          {...props}
        />
      </div>
      {formattedPreview ? (
        <p className="mt-1 text-[11px] font-medium tabular-nums text-[var(--accent-chambers)]">
          {formattedPreview}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Password input with built-in accessible visibility toggle.
 */
export function PasswordInput({
  className,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        type={visible ? "text" : "password"}
        className={cn(fieldBase, "h-10 pr-10", className)}
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? "Hide password" : "Show password"}
        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-primary)]"
      >
        {visible ? (
          <EyeSlash size={17} weight="regular" />
        ) : (
          <Eye size={17} weight="regular" />
        )}
      </button>
    </div>
  );
}
