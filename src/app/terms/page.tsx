import type { Metadata } from "next";
import Link from "next/link";
import { DeedlyLogo } from "@/components/brand/deedly-logo";

export const metadata: Metadata = {
  title: "Terms of Use",
  description:
    "Terms of use, MIT open-source license notice, and statutory notice disclaimer for Deedly.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--ink-primary)]">
      <header className="border-b border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="inline-flex items-center">
            <DeedlyLogo variant="compact" />
          </Link>
          <div className="flex items-center gap-5">
            <Link
              href="/docs"
              className="text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:underline"
            >
              Docs
            </Link>
            <Link
              href="/sign-in"
              className="text-xs font-semibold text-[var(--accent-chambers)] hover:underline"
            >
              Sign in
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--accent-brass)]">
          Terms &amp; Fiduciary Disclaimer
        </p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.02em] sm:text-4xl">
          Terms of Use
        </h1>
        <p className="mt-3 text-sm text-[var(--ink-secondary)]">
          Effective date: December 2026
        </p>

        <div className="mt-8 space-y-7 text-sm leading-relaxed text-[var(--ink-secondary)]">
          <section className="space-y-2">
            <h2 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
              1. Software purpose &amp; no legal advice
            </h2>
            <p>
              Deedly is an administrative, ledger, and workflow workspace for
              legal chambers and property managers. Statutory notice date
              calculations (including Notice to Quit windows and Seven-Day
              Notices of Owner&apos;s Intention) and generated PDF drafts are
              productivity aids only and do <strong>not</strong> constitute
              legal advice. Qualified legal counsel must independently review,
              verify, and endorse every notice before service or court filing.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
              2. Fiduciary accounting &amp; bank transfers
            </h2>
            <p>
              Deedly records rent receipts, management commissions, property
              expenses, caution deposits, and client remittance statements.
              Deedly does not hold client funds or execute bank transfers on
              your behalf — all bank disbursements are executed directly by the
              chamber through its licensed financial institutions.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
              3. Account security &amp; team administration
            </h2>
            <p>
              Each chamber&apos;s Principal Counsel is responsible for managing
              staff invitations, role permissions, and timely access revocation
              when staff depart. We strongly recommend enabling two-factor
              authentication (2FA) under Settings &rarr; My account.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
              4. MIT open-source license
            </h2>
            <p>
              Deedly is provided &ldquo;as is&rdquo;, without warranty of any
              kind, express or implied, under the terms of the MIT License.
            </p>
          </section>
        </div>

        <div className="mt-12 flex items-center gap-6 border-t border-[var(--border-hairline)] pt-6 text-xs text-[var(--ink-muted)]">
          <Link href="/" className="hover:text-[var(--ink-primary)]">
            &larr; Back to home
          </Link>
          <Link href="/privacy" className="hover:text-[var(--ink-primary)]">
            Privacy Policy
          </Link>
        </div>
      </main>
    </div>
  );
}
