import { ArrowLeft, ArrowRight } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/seo/json-ld";
import { resolveAppUrl } from "@/lib/email";

export const metadata: Metadata = {
  title: "Client Trust Accounting & Landlord Remittances",
  description:
    "How Deedly enforces RPC Rule 23 ring-fenced client trust buckets, management fee splits, caution deposit settlements, property expenses, and 1-step landlord remittance statements.",
  alternates: { canonical: "/docs/trust-accounting" },
};

export default function TrustAccountingDocsPage() {
  const appUrl = resolveAppUrl();

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "TechArticle",
    headline: "Client Trust Accounting & Landlord Remittances in Deedly",
    description:
      "RPC Rule 23 isolated fund buckets, append-only ledger immutability, caution deposit settlement, and 1-step landlord payouts.",
    url: `${appUrl}/docs/trust-accounting`,
    author: { "@type": "Organization", name: "Deedly" },
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${appUrl}/` },
      { "@type": "ListItem", position: 2, name: "Docs", item: `${appUrl}/docs` },
      {
        "@type": "ListItem",
        position: 3,
        name: "Trust Accounting",
        item: `${appUrl}/docs/trust-accounting`,
      },
    ],
  };

  return (
    <div className="space-y-8">
      <JsonLd data={articleJsonLd} />
      <JsonLd data={breadcrumbJsonLd} />

      <header className="border-b border-[var(--border-hairline)] pb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-brass)]">
          Fiduciary Finance · RPC Rule 23
        </p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-4xl">
          Client trust accounting &amp; landlord remittances
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[var(--ink-secondary)]">
          Under Nigerian Rules of Professional Conduct (RPC Rule 23), client
          monies must never be commingled with chambers revenue. Deedly enforces
          this separation automatically at the database level on every single
          payment.
        </p>
      </header>

      <section className="space-y-4">
        <h2 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
          Four strictly isolated fund buckets
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[
            {
              title: "Landlord Trust",
              body: "Gross rent collected on behalf of the landlord, minus your chamber's management commission and landlord-approved property expenses. Only this bucket is ever remitted to the landlord.",
            },
            {
              title: "Chamber Revenue",
              body: "Management fees, agency fees, and legal drafting fees earned by your law firm. Kept completely separate from client trust balances.",
            },
            {
              title: "Caution Deposit",
              body: "Refundable security deposits held in trust until move-out. Settled separately via partial repair deductions or full refund to the tenant.",
            },
            {
              title: "Service Charge",
              body: "Estate diesel, security, waste, and common-area collections tracked against estate maintenance expenses without distorting landlord rent.",
            },
          ].map((bucket) => (
            <div
              key={bucket.title}
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-4"
            >
              <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
                {bucket.title}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                {bucket.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
          1-step payouts for Principals &amp; drafts for Accountants
        </h2>
        <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
          When a <strong className="text-[var(--ink-primary)]">Principal Counsel</strong>{" "}
          (or any staff member with payout approval authority) opens{" "}
          <em>Payouts → New remittance batch</em>, Deedly displays the
          landlord&apos;s payout bank account with a 1-click Copy button. Enter
          your bank transfer reference and click{" "}
          <strong className="text-[var(--ink-primary)]">
            Record payout &amp; issue statement
          </strong>{" "}
          to settle the trust balance to exact zero and generate a 3-column PDF
          statement (<code className="font-mono text-xs">STM-YYYY-NNNN</code>)
          in one step.
        </p>
        <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
          For larger firms where an Accountant or Associate prepares statements
          for partner review, preparer-only staff submit a{" "}
          <strong className="text-[var(--ink-primary)]">Draft</strong> that the
          Principal can approve and pay directly in one click.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
          Append-only immutability &amp; audit CSV exports
        </h2>
        <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
          Real ledger entries cannot be silently edited or deleted — PostgreSQL
          database triggers block mutations permanently. If a clerk enters the
          wrong amount, Principal Counsel can post a{" "}
          <strong className="text-[var(--ink-primary)]">
            Payment Reversal
          </strong>{" "}
          with a written reason, restoring the balance while preserving an
          auditable paper trail. You can filter the ledger by date range or
          landlord and export clean CSV spreadsheets anytime.
        </p>
      </section>

      <nav
        aria-label="Guide pagination"
        className="flex items-center justify-between border-t border-[var(--border-hairline)] pt-6 text-xs font-semibold"
      >
        <Link
          href="/docs"
          className="inline-flex items-center gap-1.5 text-[var(--ink-secondary)] hover:text-[var(--accent-chambers)]"
        >
          <ArrowLeft size={13} weight="bold" />
          <span>Getting started</span>
        </Link>
        <Link
          href="/docs/statutory-notices"
          className="inline-flex items-center gap-1.5 text-[var(--accent-chambers)] hover:underline"
        >
          <span>Statutory notices</span>
          <ArrowRight size={13} weight="bold" />
        </Link>
      </nav>
    </div>
  );
}
