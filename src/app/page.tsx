import {
  ArrowRight,
  Bank,
  Buildings,
  Coffee,
  FolderLock,
  Gavel,
  GithubLogo,
  Key,
  Receipt,
  Scales,
  ShieldCheck,
  UsersThree,
} from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { DeedlyLogo } from "@/components/brand/deedly-logo";
import { ActionLink } from "@/components/layout/nav-feedback";
import { LandingPreview } from "@/components/marketing/landing-preview";
import { getSupportUrl } from "@/lib/env";
import { getSession } from "@/lib/session";

const WORKFLOW_STEPS = [
  {
    step: "01",
    icon: UsersThree,
    title: "Register landlords",
    description:
      "Store individual, corporate, or family-estate clients with payout bank accounts and custom commission rates.",
  },
  {
    step: "02",
    icon: Buildings,
    title: "Map properties & units",
    description:
      "Track blocks of flats, plazas, duplexes, or land with C of O details, survey numbers, and rentable units.",
  },
  {
    step: "03",
    icon: Key,
    title: "Assign tenants & leases",
    description:
      "Open Cycle #1 with automatic Nigerian statutory notice rules and bucket-isolated caution deposits.",
  },
  {
    step: "04",
    icon: Receipt,
    title: "Log rent & issue PDFs",
    description:
      "Auto-split management fees, issue serialized letterhead receipts, and share on WhatsApp in one click.",
  },
  {
    step: "05",
    icon: Bank,
    title: "Remit to landlords",
    description:
      "Deduct authorized repair bills, export 3-column remittance PDFs, and reconcile trust balances to zero.",
  },
];

const PILLARS = [
  {
    icon: Scales,
    title: "Ring-fenced fiduciary trust ledger",
    description:
      "Every kobo is stored in integer minor units inside strictly append-only PostgreSQL tables. Landlord rent, chamber fees, service charges, and caution deposits never mix — and mistakes are corrected only via Principal-approved reversals.",
  },
  {
    icon: Gavel,
    title: "Nigerian statutory notice engine",
    description:
      "Differentiates Lagos State Tenancy Law 2011 periodic rules from classic anniversary-eve jurisdictions and fixed-term leases. Enforces Counsel sign-off before service and guards Stage 2 Seven-Day Notices until Stage 1 expires.",
  },
  {
    icon: FolderLock,
    title: "Private, audited document vault",
    description:
      "Keep title deeds, executed agreements, proofs of service, and repair invoices privately encrypted per chamber. Every download generates a 90-second signed link and records a permanent audit entry.",
  },
];

export default async function PublicHomePage() {
  let isSignedIn = false;
  try {
    const session = await getSession();
    isSignedIn = Boolean(session?.user);
  } catch {
    isSignedIn = false;
  }

  const supportUrl = getSupportUrl();

  return (
    <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--ink-primary)]">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--surface-ledger)]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <Link href="/" className="inline-flex items-center">
            <DeedlyLogo variant="compact" />
          </Link>

          <nav
            aria-label="Homepage sections"
            className="hidden items-center gap-7 text-sm font-medium text-[var(--ink-secondary)] md:flex"
          >
            <a
              href="#workflow"
              className="transition-colors hover:text-[var(--accent-chambers)]"
            >
              How it works
            </a>
            <a
              href="#capabilities"
              className="transition-colors hover:text-[var(--accent-chambers)]"
            >
              Fiduciary controls
            </a>
            <a
              href="#open-source"
              className="transition-colors hover:text-[var(--accent-chambers)]"
            >
              Open source
            </a>
          </nav>

          <div className="flex items-center gap-2">
            {isSignedIn ? (
              <ActionLink href="/dashboard" size="sm">
                <span>Open dashboard</span>
                <ArrowRight size={14} weight="bold" />
              </ActionLink>
            ) : (
              <>
                <ActionLink
                  href="/sign-in"
                  variant="secondary"
                  size="sm"
                >
                  Sign in
                </ActionLink>
                <ActionLink href="/sign-up" size="sm">
                  <span>Start workspace</span>
                  <ArrowRight size={14} weight="bold" />
                </ActionLink>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        {/* Editorial Hero + Interactive Workspace Preview */}
        <section className="border-b border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 md:py-20 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14 lg:px-8">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)] px-3 py-1 text-xs font-medium text-[var(--accent-brass)]">
                <ShieldCheck size={14} weight="fill" />
                <span>Open-source workspace for Nigerian legal chambers</span>
              </div>

              <h1 className="mt-5 font-display text-4xl leading-[1.12] font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-5xl">
                Fiduciary property &amp; tenancy management, built for law
                chambers.
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-[var(--ink-secondary)]">
                Replace scattered spreadsheets and folders with one calm,
                audit-grade ledger. Manage landlord portfolios, calculate
                Nigerian statutory notice cutoffs, issue serialized PDF
                receipts, and remit net trust balances with complete clarity.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <ActionLink
                  href={isSignedIn ? "/dashboard" : "/sign-up"}
                  size="lg"
                >
                  <span>
                    {isSignedIn
                      ? "Go to your dashboard"
                      : "Create your chamber workspace"}
                  </span>
                  <ArrowRight size={16} weight="bold" />
                </ActionLink>
                <a
                  href="https://github.com/Donugob/deedly"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-11 items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-ledger)] px-5 text-sm font-medium text-[var(--ink-primary)] shadow-[var(--shadow-card)] transition-colors hover:bg-[var(--surface-subtle)]"
                >
                  <GithubLogo size={17} weight="regular" />
                  <span>View on GitHub</span>
                </a>
              </div>

              <p className="mt-5 text-xs text-[var(--ink-muted)]">
                Free under the MIT License · No unit caps · No seat paywalls ·
                Row-Level Security isolated per chamber.
              </p>
            </div>

            <LandingPreview />
          </div>
        </section>

        {/* 5-Step Chamber Lifecycle */}
        <section
          id="workflow"
          className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8"
        >
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)] sm:text-3xl">
              From landlord retainer to settled remittance in five clear steps.
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-secondary)]">
              Every screen in Deedly follows the natural rhythm of real estate
              brief management — so principals, associates, litigation clerks,
              and accountants always know what happens next.
            </p>
          </div>

          <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {WORKFLOW_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <li
                  key={item.step}
                  className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-5 shadow-[var(--shadow-card)]"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--accent-chambers-soft)] text-[var(--accent-chambers)]">
                      <Icon size={18} weight="regular" />
                    </span>
                    <span className="font-mono text-xs font-semibold text-[var(--accent-brass)]">
                      {item.step}
                    </span>
                  </div>
                  <h3 className="mt-4 text-sm font-semibold text-[var(--ink-primary)]">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
                    {item.description}
                  </p>
                </li>
              );
            })}
          </ol>
        </section>

        {/* Three Fiduciary Pillars */}
        <section
          id="capabilities"
          className="border-y border-[var(--border-hairline)] bg-[var(--surface-ledger)]"
        >
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)] sm:text-3xl">
                Designed around Nigerian legal &amp; fiduciary realities.
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-secondary)]">
                Generic landlord apps break down when handling client trust
                accounts, partial payments, Counsel notice verification, and
                multi-property statements. Deedly models them natively.
              </p>
            </div>

            <div className="mt-10 grid gap-6 lg:grid-cols-3">
              {PILLARS.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <div
                    key={pillar.title}
                    className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-6"
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--accent-chambers)] text-white">
                      <Icon size={20} weight="regular" />
                    </span>
                    <h3 className="mt-4 font-display text-xl font-semibold text-[var(--ink-primary)]">
                      {pillar.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
                      {pillar.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Open-Source MIT Closing CTA */}
        <section
          id="open-source"
          className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8"
        >
          <div className="bg-chambers-grid overflow-hidden rounded-2xl px-6 py-12 text-white sm:px-12">
            <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-center">
              <div className="max-w-2xl">
                <div className="mb-3 h-0.5 w-10 rounded-full bg-[#C99A3B]" />
                <h2 className="font-display text-2xl font-semibold sm:text-3xl">
                  Open source, sovereign, and ready for your chamber today.
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-emerald-100/80">
                  Run your entire portfolio online or self-host on your own
                  PostgreSQL database. Deedly is 100% MIT open source — no
                  per-unit fees, no locked exports.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <ActionLink
                  href={isSignedIn ? "/dashboard" : "/sign-up"}
                  variant="brass"
                  size="lg"
                >
                  <span>
                    {isSignedIn ? "Open dashboard" : "Set up your chamber"}
                  </span>
                  <ArrowRight size={15} weight="bold" />
                </ActionLink>
                {supportUrl ? (
                  <a
                    href={supportUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-11 items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-4 text-sm font-medium text-white transition-colors hover:bg-white/15"
                  >
                    <Coffee size={16} weight="regular" />
                    <span>Support Deedly</span>
                  </a>
                ) : null}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Clean Footer */}
      <footer className="border-t border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 py-8 text-xs text-[var(--ink-secondary)] sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <DeedlyLogo variant="compact" />
            <span className="text-[var(--ink-muted)]">·</span>
            <span>MIT License</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link
              href="/sign-in"
              className="hover:text-[var(--accent-chambers)] hover:underline"
            >
              Sign in
            </Link>
            <Link
              href="/sign-up"
              className="hover:text-[var(--accent-chambers)] hover:underline"
            >
              Create workspace
            </Link>
            <a
              href="https://github.com/Donugob/deedly"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[var(--accent-chambers)] hover:underline"
            >
              GitHub Repository
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
