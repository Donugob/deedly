"use client";

import { CircleNotch } from "@phosphor-icons/react";
import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg text-sm font-medium transition-[background-color,border-color,color,box-shadow,transform] duration-150 active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-chambers)] disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary:
          "bg-[var(--accent-chambers)] text-white shadow-[0_1px_2px_rgba(14,27,23,0.18)] hover:bg-[var(--accent-chambers-hover)]",
        secondary:
          "border border-[var(--border-strong)] bg-[var(--surface-ledger)] text-[var(--ink-primary)] shadow-[0_1px_1px_rgba(14,27,23,0.03)] hover:bg-[var(--surface-subtle)]",
        ghost:
          "text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]",
        brass:
          "border border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)] text-[var(--accent-brass)] hover:bg-[#f3e7cb]",
        danger:
          "border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] text-[var(--status-overdue-fg)] hover:bg-red-100",
      },
      size: {
        sm: "h-8 px-3 text-xs",
        md: "h-9.5 px-4 text-sm",
        lg: "h-11 px-5 text-sm",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
}

export function Button({
  className,
  variant,
  size,
  type = "button",
  loading = false,
  disabled,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? (
        <CircleNotch
          size={15}
          weight="bold"
          aria-hidden="true"
          className="animate-spin shrink-0"
        />
      ) : null}
      {children}
    </button>
  );
}
