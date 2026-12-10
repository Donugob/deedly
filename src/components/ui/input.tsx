"use client";

import { CaretDown, Eye, EyeSlash } from "@phosphor-icons/react";
import {
  useRef,
  useState,
  type ComponentProps,
  type InputHTMLAttributes,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { formatMinorUnits, parseMajorToMinor } from "@/lib/money";
import { cn } from "@/lib/utils";

const fieldBase =
  "deedly-field w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-ledger)] px-3 py-2 text-base md:text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] transition-colors duration-150 hover:border-[#9eb0a7] focus:border-[var(--accent-chambers)] focus:outline-none focus:ring-3 focus:ring-[var(--accent-chambers)]/12 disabled:cursor-not-allowed disabled:bg-[var(--surface-subtle)] disabled:text-[var(--ink-muted)]";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(fieldBase, "h-10", className)} {...props} />;
}

export function Select({
  className,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select
        className={cn(fieldBase, "h-10 appearance-none pr-9", className)}
        {...props}
      />
      <CaretDown
        size={14}
        weight="bold"
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[var(--ink-muted)]"
      />
    </div>
  );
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
          <span aria-hidden="true" className="ml-0.5 text-[var(--status-overdue-fg)]">
            *
          </span>
        ) : null}
      </label>
      {hint ? (
        <p className="mt-0.5 text-xs leading-snug text-[var(--ink-muted)]">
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

function formatMoneyInputString(raw: string): string {
  const stripped = raw.replace(/[^\d.]/g, "");
  if (!stripped) return "";
  const dotIdx = stripped.indexOf(".");
  const intPart = dotIdx >= 0 ? stripped.slice(0, dotIdx) : stripped;
  const decPart =
    dotIdx >= 0 ? stripped.slice(dotIdx + 1).replace(/\./g, "").slice(0, 2) : null;
  const normalizedInt = intPart.replace(/^0+(?=\d)/, "");
  const formattedInt = normalizedInt.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return decPart !== null ? `${formattedInt || "0"}.${decPart}` : formattedInt;
}

/**
 * Money input that prefixes the currency symbol, live-formats thousand commas
 * inside the field as you type, and displays a formatted readout so users
 * never miscount zeroes.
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
  const inputRef = useRef<HTMLInputElement>(null);
  const [internalVal, setInternalVal] = useState(() =>
    formatMoneyInputString(String(defaultValue ?? "")),
  );
  const displayVal = isControlled
    ? formatMoneyInputString(String(value ?? ""))
    : internalVal;
  const code = currency.trim().toUpperCase() || "NGN";
  const symbol = CURRENCY_SYMBOLS[code] ?? code;

  let formattedPreview: string | null = null;
  if (displayVal.trim()) {
    try {
      const minor = parseMajorToMinor(displayVal);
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
          ref={inputRef}
          type="text"
          inputMode="decimal"
          value={displayVal}
          onChange={(e) => {
            const rawValue = e.target.value;
            const caretPos = e.target.selectionStart ?? rawValue.length;
            const digitsBeforeCaret = rawValue
              .slice(0, caretPos)
              .replace(/[^\d.]/g, "").length;

            const formatted = formatMoneyInputString(rawValue);
            e.target.value = formatted;
            if (!isControlled) setInternalVal(formatted);
            onChange?.(e);

            // Restore caret position across thousand-separator insertions
            requestAnimationFrame(() => {
              const el = inputRef.current;
              if (!el || document.activeElement !== el) return;
              let seen = 0;
              let nextCaret = formatted.length;
              for (let i = 0; i < formatted.length; i++) {
                if (/[\d.]/.test(formatted[i])) {
                  seen += 1;
                }
                if (seen >= digitsBeforeCaret) {
                  nextCaret = digitsBeforeCaret === 0 ? 0 : i + 1;
                  break;
                }
              }
              try {
                el.setSelectionRange(nextCaret, nextCaret);
              } catch {
                // ignore unsupported input types
              }
            });
          }}
          className={cn(fieldBase, "h-10 pl-11 tabular-nums", className)}
          {...props}
        />
      </div>
      <p
        aria-live="polite"
        className="mt-1 min-h-[1rem] text-xs font-medium tabular-nums text-[var(--accent-chambers)]"
      >
        {formattedPreview ?? "\u00A0"}
      </p>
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
