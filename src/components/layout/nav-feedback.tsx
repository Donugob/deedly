"use client";

import { CircleNotch } from "@phosphor-icons/react";
import Link, { useLinkStatus } from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Renders inside a Next.js <Link>. The instant the user clicks the link and
 * Next.js begins fetching the next route, this paints:
 * 1) A crisp Seal-Brass top-of-viewport progress bar
 * 2) An optional inline spinner right on the clicked control
 */
export function PendingLinkIndicator({
  showInlineSpinner = true,
  spinnerClassName,
}: {
  showInlineSpinner?: boolean;
  spinnerClassName?: string;
}) {
  const { pending } = useLinkStatus();
  if (!pending) return null;

  return (
    <>
      <span
        aria-hidden="true"
        className="deedly-route-progress pointer-events-none fixed inset-x-0 top-0 z-[70] h-[2.5px]"
      />
      {showInlineSpinner ? (
        <CircleNotch
          size={13}
          weight="bold"
          aria-hidden="true"
          className={cn(
            "ml-auto shrink-0 animate-spin text-[var(--accent-brass)]",
            spinnerClassName,
          )}
        />
      ) : null}
    </>
  );
}

/**
 * Tactile Next.js Link styled as a primary or secondary action CTA with
 * instant pending feedback so users never double-click navigation buttons.
 */
export function ActionLink({
  href,
  variant = "primary",
  size = "md",
  className,
  children,
  ...props
}: Omit<ComponentProps<typeof Link>, "className"> & {
  variant?: "primary" | "secondary" | "brass" | "ghost";
  size?: "sm" | "md" | "lg";
  className?: string;
  children: ReactNode;
}) {
  const variantClasses =
    variant === "primary"
      ? "bg-[var(--accent-chambers)] text-white shadow-[0_1px_2px_rgba(14,27,23,0.18)] hover:bg-[var(--accent-chambers-hover)]"
      : variant === "brass"
        ? "border border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)] text-[var(--accent-brass)] hover:bg-[#f3e7cb]"
        : variant === "ghost"
          ? "text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]"
          : "border border-[var(--border-strong)] bg-[var(--surface-ledger)] text-[var(--ink-primary)] shadow-[var(--shadow-card)] hover:bg-[var(--surface-subtle)]";

  const sizeClasses =
    size === "sm"
      ? "h-8 px-3 text-xs"
      : size === "lg"
        ? "h-11 px-5 text-sm"
        : "h-9.5 px-4 text-sm";

  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-[background-color,border-color,color,box-shadow,transform] duration-150 active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-chambers)]",
        variantClasses,
        sizeClasses,
        className,
      )}
      {...props}
    >
      {children}
      <PendingLinkIndicator
        spinnerClassName={
          variant === "primary" ? "ml-0.5 text-emerald-100" : "ml-0.5"
        }
      />
    </Link>
  );
}
