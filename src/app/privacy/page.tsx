import type { Metadata } from "next";
import Link from "next/link";
import { DeedlyLogo } from "@/components/brand/deedly-logo";

export const metadata: Metadata = {
  title: "Privacy & Data Protection",
  description:
    "How Deedly protects chamber records, client KYC, trust ledgers, and private documents under the Nigeria Data Protection Act (NDPA).",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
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
          Privacy &amp; Data Stewardship
        </p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.02em] sm:text-4xl">
          Privacy Policy
        </h1>
        <p className="mt-3 text-sm text-[var(--ink-secondary)]">
          Effective date: December 2026 · Built for Nigerian legal chambers and
          property fiduciaries.
        </p>

        <div className="mt-8 space-y-7 text-sm leading-relaxed text-[var(--ink-secondary)]">
          <section className="space-y-2">
            <h2 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
              1. Who owns your chamber&apos;s data
            </h2>
            <p>
              Your chamber retains complete legal ownership of every landlord
              profile, property record, tenancy agreement, payment ledger entry,
              statutory notice, and vaulted document you enter into Deedly. We
              never sell, rent, advertise against, or mine client data.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
              2. Strict multi-chamber tenant isolation
            </h2>
            <p>
              Deedly enforces database-level Row-Level Security (PostgreSQL RLS)
              scoped to each chamber&apos;s unique identifier. Queries, PDF
              generators, document downloads, and CSV exports are isolated per
              chamber so one law firm can never read or alter another firm&apos;s
              records.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
              3. Nigeria Data Protection Act (NDPA) alignment
            </h2>
            <p>
              Chambers acting as Data Controllers for landlord and tenant KYC
              details (phone numbers, email addresses, guarantor information,
              and identity document numbers) can mask sensitive IDs in standard
              views, enforce role-based access permissions, enable two-factor
              authentication, revoke departing staff immediately, and export
              their ledger records to CSV at any time.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
              4. Private document vault &amp; audit logs
            </h2>
            <p>
              Documents uploaded to the Vault are stored in private,
              chamber-isolated folders and served only via short-lived,
              authenticated download URLs. Every upload, download, archive,
              payment, remittance, and permission change is recorded in an
              append-only Activity History visible to authorized chamber roles.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
              5. Open-source &amp; self-hosting option
            </h2>
            <p>
              Deedly is open-source software released under the MIT License.
              Chambers with strict internal hosting mandates may deploy and
              operate Deedly on their own PostgreSQL and cloud infrastructure.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
              6. Optional aggregate analytics
            </h2>
            <p>
              The hosted Deedly instance may measure aggregate page traffic via
              Google Tag Manager to understand feature adoption and reliability.
              Analytics scripts are never loaded on password-reset or
              email-verification token pages, query strings are stripped on
              in-app navigation, and no client names, ledger amounts, or vaulted
              documents are ever sent. Self-hosted open-source deployments run
              with zero third-party analytics unless{" "}
              <code className="font-mono text-xs">NEXT_PUBLIC_GTM_ID</code> is
              explicitly configured.
            </p>
          </section>
        </div>

        <div className="mt-12 flex items-center gap-6 border-t border-[var(--border-hairline)] pt-6 text-xs text-[var(--ink-muted)]">
          <Link href="/" className="hover:text-[var(--ink-primary)]">
            &larr; Back to home
          </Link>
          <Link href="/terms" className="hover:text-[var(--ink-primary)]">
            Terms of Use
          </Link>
        </div>
      </main>
    </div>
  );
}
