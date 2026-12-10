import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/seo/json-ld";
import { resolveAppUrl } from "@/lib/email";
import { DOC_GUIDES } from "@/lib/seo-content";

export const metadata: Metadata = {
  title: "Getting Started & Chamber User Guide",
  description:
    "Step-by-step guide to setting up a Nigerian legal chamber in Deedly — from landlords, properties, and leases to serialized Naira rent receipts and 1-step landlord remittances.",
  alternates: { canonical: "/docs" },
};

export default function DocsIndexPage() {
  const appUrl = resolveAppUrl();

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "TechArticle",
    headline: "Getting Started with Deedly — Chamber User Guide",
    description:
      "Step-by-step workflow for Nigerian legal chambers managing landlord portfolios, client trust accounting, statutory notices, and private documents.",
    url: `${appUrl}/docs`,
    author: { "@type": "Organization", name: "Deedly" },
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${appUrl}/` },
      { "@type": "ListItem", position: 2, name: "Docs", item: `${appUrl}/docs` },
    ],
  };

  return (
    <div className="space-y-8">
      <JsonLd data={articleJsonLd} />
      <JsonLd data={breadcrumbJsonLd} />

      <header className="border-b border-[var(--border-hairline)] pb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-brass)]">
          User Guide · Quick Start
        </p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-4xl">
          Getting started with Deedly
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[var(--ink-secondary)]">
          Deedly is a free, open-source fiduciary workspace designed for
          Nigerian legal chambers and property consultants. Share this guide
          with your Associates, Clerks, and Accountants so everyone follows the
          same disciplined workflow from Day 1.
        </p>
      </header>

      <section className="space-y-4">
        <h2 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
          1. Account setup &amp; chamber letterhead
        </h2>
        <ol className="list-decimal space-y-2.5 pl-5 text-sm leading-relaxed text-[var(--ink-secondary)]">
          <li>
            <strong className="text-[var(--ink-primary)]">
              Create your account &amp; confirm your email:
            </strong>{" "}
            Sign up with your work email and click the confirmation link sent to
            your inbox. Invited team members who set their password from an
            invite email are verified automatically.
          </li>
          <li>
            <strong className="text-[var(--ink-primary)]">
              Configure your chamber profile:
            </strong>{" "}
            Enter your firm name, official email, default currency (NGN, USD,
            GBP, or EUR), and standard management commission rate (typically
            10%).
          </li>
          <li>
            <strong className="text-[var(--ink-primary)]">
              Add your rent collection bank &amp; firm crest:
            </strong>{" "}
            Under <em>Settings → Chamber profile</em>, upload your firm logo and
            enter the bank account where tenants should pay rent. Deedly never
            connects to or debits your bank — those details are printed on
            tenant rent reminders and PDF letterheads.
          </li>
        </ol>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
          2. The 5-step chamber workflow
        </h2>
        <div className="space-y-3">
          {[
            {
              step: "Step 1 — Register a Landlord (Client)",
              detail:
                "Record the property owner (individual, corporate, or estate trust), their payout bank details, and any custom management fee percentage if different from your chamber default.",
            },
            {
              step: "Step 2 — Add Properties & Rentable Units",
              detail:
                "Map blocks of flats, plazas, duplexes, or land parcels along with C of O / survey details and each rentable unit (e.g., Flat 1A, Shop 2).",
            },
            {
              step: "Step 3 — Assign a Tenant & Lease",
              detail:
                "Bind a tenant to a vacant unit. Deedly opens Billing Cycle #1, applies Nigerian statutory notice defaults (Lagos or classic anniversary rules), and records any caution deposit or service charge in isolated fund buckets.",
            },
            {
              step: "Step 4 — Log Rent & Issue a Serialized PDF Receipt",
              detail:
                "When rent arrives, click Log rent payment. Deedly automatically splits your chamber's management fee, credits Landlord Trust, advances the rent cycle when paid in full, and issues a serialized PDF receipt (RCP-YYYY-NNNN) ready to email or share on WhatsApp.",
            },
            {
              step: "Step 5 — Pay Out the Landlord (Remittance)",
              detail:
                "Open Payouts, review collected rent minus fees and approved property expenses, copy the landlord's bank account, enter your bank transfer reference, and issue a 3-column paid PDF statement (STM-YYYY-NNNN) in one step.",
            },
          ].map((item) => (
            <div
              key={item.step}
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-4"
            >
              <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
                {item.step}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                {item.detail}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
          3. Moving from Excel? Use Bulk CSV Import
        </h2>
        <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
          If your chamber already tracks properties in spreadsheets, open{" "}
          <strong className="text-[var(--ink-primary)]">Import</strong> from the
          dashboard to download the ready-made CSV template. Deedly validates
          every row before importing landlords, properties, units, and active
          tenancies in one clean batch.
        </p>
      </section>

      <section className="border-t border-[var(--border-hairline)] pt-6">
        <h2 className="font-display text-lg font-semibold text-[var(--ink-primary)]">
          Explore the rest of the guide
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {DOC_GUIDES.slice(1).map((guide) => (
            <Link
              key={guide.href}
              href={guide.href}
              className="group rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-4 transition-colors hover:border-[var(--accent-chambers)]/50 hover:bg-[var(--surface-subtle)]"
            >
              <p className="flex items-center justify-between text-sm font-semibold text-[var(--ink-primary)] group-hover:text-[var(--accent-chambers)]">
                <span>{guide.shortTitle}</span>
                <ArrowRight size={14} weight="bold" />
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                {guide.description}
              </p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
