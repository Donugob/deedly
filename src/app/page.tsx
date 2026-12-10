import { ArrowRight, GithubLogo, LockKey } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { DeedlyLogo } from "@/components/brand/deedly-logo";
import { SupportTriggerButton } from "@/components/domain/support-deedly-sheet";
import { HeaderAuthCta } from "@/components/marketing/header-auth-cta";
import { LandingPreview } from "@/components/marketing/landing-preview";
import { JsonLd } from "@/components/seo/json-ld";
import { resolveAppUrl } from "@/lib/email";
import { getSupportUrl, isBachsConfigured } from "@/lib/env";
import { DEEDLY_FAQS, SOFTWARE_FEATURES } from "@/lib/seo-content";

export const revalidate = 3600;

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

const WORKFLOW_STEPS = [
  {
    step: "1",
    title: "Register landlords",
    description:
      "Record individual, corporate, or estate clients with settlement bank accounts and commission terms.",
  },
  {
    step: "2",
    title: "Map properties & units",
    description:
      "Organize blocks of flats, plazas, duplexes, and land with C of O details, survey numbers, and rentable units.",
  },
  {
    step: "3",
    title: "Assign tenants & leases",
    description:
      "Open Cycle #1 with automatic Nigerian statutory notice rules and isolated caution deposits.",
  },
  {
    step: "4",
    title: "Log rent & issue PDFs",
    description:
      "Split management fees automatically, generate letterhead PDF receipts, and share on WhatsApp.",
  },
  {
    step: "5",
    title: "Pay out landlords",
    description:
      "Deduct authorized repair bills, export 3-column settlement PDFs, and clear trust balances to zero.",
  },
];

export default function PublicHomePage() {
  const supportUrl = getSupportUrl();
  const bachsEnabled = isBachsConfigured();
  const appUrl = resolveAppUrl();
  const homeFaqs = DEEDLY_FAQS.filter((f) => f.featuredOnHome);

  const softwareJsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Deedly",
    applicationCategory: "BusinessApplication",
    applicationSubCategory: "Legal Property & Client Trust Accounting Software",
    operatingSystem: "Web",
    url: appUrl,
    license: "https://opensource.org/licenses/MIT",
    isAccessibleForFree: true,
    areaServed: {
      "@type": "Country",
      name: "Nigeria",
    },
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "NGN",
    },
    description:
      "Open-source fiduciary property management, RPC Rule 23 client trust accounting, Nigerian statutory Notice to Quit tracking, landlord remittances, and private document vault for legal chambers.",
    featureList: SOFTWARE_FEATURES,
  };

  const organizationJsonLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "Deedly",
    url: appUrl,
    logo: `${appUrl}/icon.svg`,
    sameAs: ["https://github.com/Donugob/deedly"],
  };

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: homeFaqs.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };

  return (
    <div className="min-h-dvh bg-[var(--surface-canvas)] text-[var(--ink-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[80] focus:rounded-lg focus:bg-[var(--accent-chambers)] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>
      <JsonLd data={softwareJsonLd} />
      <JsonLd data={organizationJsonLd} />
      <JsonLd data={faqJsonLd} />
      {/* Editorial Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--surface-ledger)]/94 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link href="/" className="inline-flex items-center">
            <DeedlyLogo variant="compact" />
          </Link>

          <nav
            aria-label="Homepage sections"
            className="hidden items-center gap-8 text-sm font-medium text-[var(--ink-secondary)] md:flex"
          >
            <a
              href="#workflow"
              className="transition-colors hover:text-[var(--ink-primary)]"
            >
              How it works
            </a>
            <a
              href="#capabilities"
              className="transition-colors hover:text-[var(--ink-primary)]"
            >
              Fiduciary controls
            </a>
            <Link
              href="/docs"
              className="transition-colors hover:text-[var(--ink-primary)]"
            >
              Docs
            </Link>
            <a
              href="#faq"
              className="transition-colors hover:text-[var(--ink-primary)]"
            >
              FAQ
            </a>
          </nav>

          <HeaderAuthCta variant="header" />
        </div>
      </header>

      <main id="main-content" tabIndex={-1}>
        {/* Editorial Hero + Chamber Specimen */}
        <section className="border-b border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 md:py-24 lg:grid-cols-[1.08fr_0.92fr] lg:gap-16 lg:px-8">
            <div>
              <h1 className="font-display text-[2.35rem] leading-[1.08] font-semibold tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[3.25rem]">
                Fiduciary property &amp; tenancy management for Nigerian law
                chambers.
              </h1>

              <p className="mt-5 max-w-lg text-base leading-relaxed text-[var(--ink-secondary)]">
                Replace scattered spreadsheets and folders with one calm,
                audit-grade workspace. Track landlord portfolios, calculate
                statutory notice cutoffs, issue serialized PDF receipts, and
                settle net trust balances clearly.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <HeaderAuthCta variant="hero" />
                <a
                  href="https://github.com/Donugob/deedly"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-11 items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-ledger)] px-5 text-sm font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
                >
                  <GithubLogo size={17} weight="regular" />
                  <span>GitHub</span>
                </a>
              </div>

              <p className="mt-6 text-xs text-[var(--ink-muted)]">
                Free under the MIT License with Row-Level Security isolation per
                chamber — no unit caps or seat paywalls.
              </p>
            </div>

            <LandingPreview />
          </div>
        </section>

        {/* 5-Step Ruled Architectural Lifecycle */}
        <section
          id="workflow"
          className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-20 lg:px-8"
        >
          <div className="max-w-xl">
            <h2 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-3xl">
              From landlord retainer to settled payout in five steps.
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-secondary)]">
              Every screen follows the real rhythm of property brief management
              so principals, associates, clerks, and accountants stay aligned.
            </p>
          </div>

          <ol className="mt-10 grid divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] bg-[var(--surface-ledger)] lg:grid-cols-5 lg:divide-x lg:divide-y-0">
            {WORKFLOW_STEPS.map((item) => (
              <li key={item.step} className="p-5 sm:p-6">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-[var(--border-strong)] text-xs font-semibold tabular-nums text-[var(--accent-chambers)]">
                  {item.step}
                </span>
                <h3 className="mt-4 text-sm font-semibold text-[var(--ink-primary)]">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
                  {item.description}
                </p>
              </li>
            ))}
          </ol>
        </section>

        {/* Asymmetric Fiduciary Controls Showcase */}
        <section
          id="capabilities"
          className="border-y border-[var(--border-hairline)] bg-[var(--surface-ledger)]"
        >
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-20 lg:px-8">
            <div className="max-w-xl">
              <h2 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-3xl">
                Built around Nigerian legal and fiduciary realities.
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-secondary)]">
                Generic landlord apps break down on client trust separation,
                partial rent payments, Counsel notice sign-off, and
                multi-property statements.
              </p>
            </div>

            <div className="mt-12 divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
              {/* Control 1: Trust Ledger */}
              <div className="grid items-center gap-8 py-10 lg:grid-cols-[1fr_1.05fr] lg:gap-14">
                <div>
                  <h3 className="font-display text-xl font-semibold text-[var(--ink-primary)] sm:text-2xl">
                    Ring-fenced fiduciary trust ledger
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-secondary)]">
                    Every kobo is stored in integer minor units inside
                    append-only PostgreSQL tables. Landlord rent, chamber fees,
                    service charges, and caution deposits never mix, and errors
                    are corrected only via Principal-approved reversals.
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-5">
                  <div className="flex items-center justify-between text-xs font-medium text-[var(--ink-secondary)]">
                    <span>Automatic rent receipt split</span>
                    <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
                      ₦5,000,000.00
                    </span>
                  </div>
                  <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-[var(--border-hairline)]">
                    <div
                      className="bg-[var(--accent-chambers)]"
                      style={{ width: "90%" }}
                    />
                    <div
                      className="bg-[var(--accent-brass)]"
                      style={{ width: "10%" }}
                    />
                  </div>
                  <div className="mt-3.5 grid grid-cols-2 gap-4 text-xs">
                    <div>
                      <p className="text-[var(--ink-muted)]">Landlord funds</p>
                      <p className="mt-0.5 font-semibold tabular-nums text-[var(--accent-chambers)]">
                        ₦4,500,000.00 (90%)
                      </p>
                    </div>
                    <div>
                      <p className="text-[var(--ink-muted)]">Chamber fees</p>
                      <p className="mt-0.5 font-semibold tabular-nums text-[var(--accent-brass)]">
                        ₦500,000.00 (10%)
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Control 2: Statutory Notice Engine */}
              <div className="grid items-center gap-8 py-10 lg:grid-cols-[1fr_1.05fr] lg:gap-14">
                <div>
                  <h3 className="font-display text-xl font-semibold text-[var(--ink-primary)] sm:text-2xl">
                    Nigerian statutory notice engine
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-secondary)]">
                    Differentiates Lagos State Tenancy Law 2011 periodic rules
                    from classic anniversary-eve jurisdictions and fixed-term
                    leases. Enforces Counsel sign-off before service and guards
                    Stage 2 Seven-Day Notices until Stage 1 expires.
                  </p>
                </div>
                <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-xs">
                  <div className="flex items-center justify-between gap-4 px-4 py-3.5">
                    <div>
                      <p className="font-semibold text-[var(--ink-primary)]">
                        Lagos State (Tenancy Law 2011)
                      </p>
                      <p className="mt-0.5 text-[var(--ink-secondary)]">
                        Yearly periodic tenancy, flexible 6-month notice
                      </p>
                    </div>
                    <span className="shrink-0 font-medium text-[var(--accent-chambers)]">
                      No anniversary trap
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4 px-4 py-3.5">
                    <div>
                      <p className="font-semibold text-[var(--ink-primary)]">
                        FCT Abuja &amp; Classic States
                      </p>
                      <p className="mt-0.5 text-[var(--ink-secondary)]">
                        Must terminate on eve of tenancy anniversary
                      </p>
                    </div>
                    <span className="shrink-0 font-medium text-[var(--accent-brass)]">
                      Strict cutoff alert
                    </span>
                  </div>
                </div>
              </div>

              {/* Control 3: Audited Vault */}
              <div className="grid items-center gap-8 py-10 lg:grid-cols-[1fr_1.05fr] lg:gap-14">
                <div>
                  <h3 className="font-display text-xl font-semibold text-[var(--ink-primary)] sm:text-2xl">
                    Private, audited document vault
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-secondary)]">
                    Keep title deeds, executed leases, proofs of service, and
                    repair invoices privately encrypted per chamber. Every
                    download issues a 90-second signed URL and records a
                    permanent activity log entry.
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-4 text-xs">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <LockKey
                        size={16}
                        weight="fill"
                        className="shrink-0 text-[var(--accent-chambers)]"
                      />
                      <div>
                        <p className="font-semibold text-[var(--ink-primary)]">
                          Bourdillon-Court-C-of-O.pdf
                        </p>
                        <p className="text-[var(--ink-secondary)]">
                          Title deed, private chamber vault
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 tabular-nums text-[var(--ink-muted)]">
                      90s signed link
                    </span>
                  </div>
                  <p className="mt-3 border-t border-[var(--border-hairline)] pt-2.5 text-[var(--ink-muted)]">
                    Audit trail: Opened by A. Okafor (Principal) on 5 Dec 2026
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Frequently Asked Questions (SEO + GEO + Chamber Clarity) */}
        <section
          id="faq"
          className="border-t border-[var(--border-hairline)] bg-[var(--surface-ledger)]"
        >
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-brass)]">
                  Questions from chambers
                </p>
                <h2 className="mt-2 font-display text-2xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)] sm:text-3xl">
                  Built for real Nigerian legal &amp; property practice
                </h2>
              </div>
              <Link
                href="/docs"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent-chambers)] hover:underline"
              >
                <span>Read the full user guide</span>
                <ArrowRight size={14} weight="bold" />
              </Link>
            </div>

            <dl className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
              {homeFaqs.map((item) => (
                <div
                  key={item.question}
                  className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-5"
                >
                  <dt className="text-sm font-semibold leading-snug text-[var(--ink-primary)]">
                    {item.question}
                  </dt>
                  <dd className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
                    {item.answer}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Full-Width Matte Closing Band */}
        <section id="open-source" className="bg-chambers-matte text-white">
          <div className="mx-auto flex max-w-6xl flex-col justify-between gap-8 px-4 py-16 sm:px-6 lg:flex-row lg:items-center lg:px-8 lg:py-20">
            <div className="max-w-xl">
              <h2 className="font-display text-2xl font-semibold tracking-[-0.015em] sm:text-3xl">
                Open source, sovereign, and ready for your chamber today.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-emerald-100/80">
                Use Deedly online or self-host on your own PostgreSQL database.
                Every feature is 100% MIT open source with no per-unit fees or
                locked exports.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <HeaderAuthCta variant="closing" />
              <SupportTriggerButton
                standalone
                bachsEnabled={bachsEnabled}
                fallbackSupportUrl={supportUrl}
                returnTo="landing"
                variant="inverted"
              />
            </div>
          </div>
        </section>
      </main>

      {/* Clean Footer */}
      <footer className="border-t border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 py-8 text-xs text-[var(--ink-secondary)] sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <DeedlyLogo variant="compact" />
            <span className="text-[var(--ink-muted)]">MIT License</span>
            <span aria-hidden="true" className="text-[var(--border-hairline)]">
              ·
            </span>
            <span className="text-[var(--ink-muted)]">
              Powered by{" "}
              <a
                href="https://x.com/Don_ugob"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[var(--ink-secondary)] transition-colors hover:text-[var(--accent-chambers)] hover:underline"
              >
                Ugo.B
              </a>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <Link
              href="/docs"
              className="hover:text-[var(--accent-chambers)] hover:underline"
            >
              Docs
            </Link>
            <Link
              href="/docs/faq"
              className="hover:text-[var(--accent-chambers)] hover:underline"
            >
              FAQ
            </Link>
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
            <Link
              href="/privacy"
              className="hover:text-[var(--accent-chambers)] hover:underline"
            >
              Privacy
            </Link>
            <Link
              href="/terms"
              className="hover:text-[var(--accent-chambers)] hover:underline"
            >
              Terms
            </Link>
            <SupportTriggerButton
              standalone
              bachsEnabled={bachsEnabled}
              fallbackSupportUrl={supportUrl}
              returnTo="landing"
              variant="link"
            />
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
