import Link from "next/link";
import { DeedlyLogo } from "@/components/brand/deedly-logo";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--surface-canvas)] px-4 text-center text-[var(--ink-primary)]">
      <div className="max-w-md space-y-4">
        <div className="flex justify-center pb-1">
          <Link href="/">
            <DeedlyLogo variant="compact" />
          </Link>
        </div>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-brass)]">
          404 · Record not found
        </p>
        <h1 className="font-display text-3xl font-semibold tracking-[-0.02em]">
          This page could not be found
        </h1>
        <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
          The dossier, document, or workspace route you requested may have been
          moved, archived, or belongs to a different chamber.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/dashboard"
            className="inline-flex h-10 items-center rounded-lg bg-[var(--accent-chambers)] px-4 text-sm font-medium text-white transition-colors hover:bg-[var(--accent-chambers-hover)]"
          >
            Go to dashboard
          </Link>
          <Link
            href="/"
            className="inline-flex h-10 items-center rounded-lg border border-[var(--border-strong)] bg-[var(--surface-ledger)] px-4 text-sm font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
          >
            Back to home
          </Link>
        </div>
      </div>
    </div>
  );
}
