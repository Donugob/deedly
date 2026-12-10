import { ArrowLeft, ArrowRight } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/seo/json-ld";
import { resolveAppUrl } from "@/lib/email";

export const metadata: Metadata = {
  title: "Nigerian Statutory Notice Timelines",
  description:
    "How Deedly models Lagos State Tenancy Law 2011 vs classic Recovery of Premises statutory notice periods, Counsel verification safeguards, and Stage 2 Seven-Day Owner's Intention notices.",
  alternates: { canonical: "/docs/statutory-notices" },
};

export default function StatutoryNoticesDocsPage() {
  const appUrl = resolveAppUrl();

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "TechArticle",
    headline: "Nigerian Statutory Notice Timelines in Deedly",
    description:
      "Lagos State Tenancy Law 2011 and classic Recovery of Premises notice calculation, Draft → Counsel Verify → Served workflow, and automated expiry alerts.",
    url: `${appUrl}/docs/statutory-notices`,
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
        name: "Statutory Notices",
        item: `${appUrl}/docs/statutory-notices`,
      },
    ],
  };

  return (
    <div className="space-y-8">
      <JsonLd data={articleJsonLd} />
      <JsonLd data={breadcrumbJsonLd} />

      <header className="border-b border-[var(--border-hairline)] pb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-brass)]">
          Recovery of Premises · Nigeria
        </p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-4xl">
          Nigerian statutory notice timelines
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[var(--ink-secondary)]">
          A single miscalculated expiry date can invalidate an entire recovery
          of premises suit. Deedly calculates statutory notice lengths and
          tracks your upcoming 6-month and 30-day checkpoints automatically.
        </p>
      </header>

      <section className="space-y-4">
        <h2 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
          Default statutory notice lengths by tenancy type
        </h2>
        <div className="overflow-x-auto rounded-xl border border-[var(--border-hairline)]">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-[var(--ink-secondary)]">
                <th className="px-4 py-2.5 font-semibold">Tenancy type</th>
                <th className="px-4 py-2.5 font-semibold">Statutory Notice to Quit</th>
                <th className="px-4 py-2.5 font-semibold">Stage 2 after expiry</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)] text-[var(--ink-primary)]">
              <tr>
                <td className="px-4 py-2.5 font-medium">Weekly</td>
                <td className="px-4 py-2.5">7 days</td>
                <td className="px-4 py-2.5">7-Day Owner&apos;s Intention</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-medium">Monthly</td>
                <td className="px-4 py-2.5">1 calendar month</td>
                <td className="px-4 py-2.5">7-Day Owner&apos;s Intention</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-medium">Quarterly</td>
                <td className="px-4 py-2.5">3 months</td>
                <td className="px-4 py-2.5">7-Day Owner&apos;s Intention</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-medium">Half-Yearly</td>
                <td className="px-4 py-2.5">3 months</td>
                <td className="px-4 py-2.5">7-Day Owner&apos;s Intention</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-medium">Yearly</td>
                <td className="px-4 py-2.5">6 months</td>
                <td className="px-4 py-2.5">7-Day Owner&apos;s Intention</td>
              </tr>
              <tr>
                <td className="px-4 py-2.5 font-medium">Fixed-Term</td>
                <td className="px-4 py-2.5">
                  Effluxion of time (no Notice to Quit required unless agreed)
                </td>
                <td className="px-4 py-2.5">7-Day Owner&apos;s Intention</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
          Lagos State Tenancy Law 2011 vs. Classic Anniversary Rule
        </h2>
        <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
          Under the{" "}
          <strong className="text-[var(--ink-primary)]">
            Lagos State Tenancy Law 2011
          </strong>
          , a Notice to Quit for a yearly or monthly tenancy need not terminate
          on the exact anniversary of the tenancy, provided the full statutory
          period is given. In many other Nigerian states governed by classic
          Recovery of Premises statutes, the notice must expire on the eve of
          the tenancy anniversary. Deedly lets you toggle the{" "}
          <strong className="text-[var(--ink-primary)]">Anniversary Rule</strong>{" "}
          per tenancy so cutoffs match the property&apos;s jurisdiction.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
          Counsel verification safeguard
        </h2>
        <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
          Every statutory notice follows a strict three-stage safeguard:{" "}
          <strong className="text-[var(--ink-primary)]">
            Draft → Counsel Verify → Mark Served
          </strong>
          . A Clerk can prepare a draft and generate a preview PDF, but a
          Principal or Associate Counsel must verify the legal dates before the
          notice can be marked served (with service method and server name
          recorded). Stage 2 (<em>Seven-Day Owner&apos;s Intention</em>) unlocks
          only after Stage 1 expires or for fixed-term effluxion of time.
        </p>
        <div className="rounded-xl border border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)]/50 p-4 text-xs leading-relaxed text-[var(--ink-secondary)]">
          <strong className="text-[var(--ink-primary)]">
            Practice note:
          </strong>{" "}
          Deedly is a calculation and workflow aid for legal practitioners.
          Counsel remains responsible for confirming statutory dates, tenancy
          agreements, and state-specific rules before service or court filing.
        </div>
      </section>

      <nav
        aria-label="Guide pagination"
        className="flex items-center justify-between border-t border-[var(--border-hairline)] pt-6 text-xs font-semibold"
      >
        <Link
          href="/docs/trust-accounting"
          className="inline-flex items-center gap-1.5 text-[var(--ink-secondary)] hover:text-[var(--accent-chambers)]"
        >
          <ArrowLeft size={13} weight="bold" />
          <span>Trust accounting</span>
        </Link>
        <Link
          href="/docs/team-and-security"
          className="inline-flex items-center gap-1.5 text-[var(--accent-chambers)] hover:underline"
        >
          <span>Teams &amp; security</span>
          <ArrowRight size={13} weight="bold" />
        </Link>
      </nav>
    </div>
  );
}
