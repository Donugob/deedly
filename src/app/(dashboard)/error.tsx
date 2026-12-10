"use client";

import { ArrowClockwise, WarningCircle } from "@phosphor-icons/react";
import * as Sentry from "@sentry/nextjs";
import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
    // Log sanitized client-side error reference for diagnostics
    console.error("Dashboard render error:", error.digest || error.message);
  }, [error]);

  return (
    <div className="mx-auto max-w-lg py-12">
      <div className="rounded-xl border border-[var(--status-overdue-border)] bg-[var(--surface-ledger)] p-6 text-center shadow-[var(--shadow-card)]">
        <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] text-[var(--status-overdue-fg)]">
          <WarningCircle size={22} weight="fill" />
        </span>
        <h2 className="mt-4 font-display text-xl font-semibold text-[var(--ink-primary)]">
          Unable to load this chamber view
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink-secondary)]">
          A temporary connection issue interrupted loading your records. Your
          data is safe — retry below or return to the Command Center.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <Button type="button" onClick={() => reset()}>
            <ArrowClockwise size={15} weight="bold" />
            Try again
          </Button>
          <Link
            href="/dashboard"
            className="inline-flex h-9.5 items-center rounded-lg border border-[var(--border-strong)] bg-[var(--surface-ledger)] px-4 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)]"
          >
            Return to dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
