import { ArrowLeft, ArrowRight } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/seo/json-ld";
import { resolveAppUrl } from "@/lib/email";

export const metadata: Metadata = {
  title: "Multi-Chamber Teams, Roles & Data Security",
  description:
    "How Deedly handles Principal, Associate, Clerk, and Accountant permissions, multi-chamber switching, instant revocation, TOTP 2FA, Row-Level Security, and the private Document Vault.",
  alternates: { canonical: "/docs/team-and-security" },
};

export default function TeamAndSecurityDocsPage() {
  const appUrl = resolveAppUrl();

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "TechArticle",
    headline: "Multi-Chamber Teams, Roles & Security in Deedly",
    description:
      "Role-based access control, multi-chamber membership, instant revocation, 2FA, PostgreSQL Row-Level Security, and private vault access trails.",
    url: `${appUrl}/docs/team-and-security`,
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
        name: "Teams & Security",
        item: `${appUrl}/docs/team-and-security`,
      },
    ],
  };

  return (
    <div className="space-y-8">
      <JsonLd data={articleJsonLd} />
      <JsonLd data={breadcrumbJsonLd} />

      <header className="border-b border-[var(--border-hairline)] pb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-brass)]">
          Governance · Isolation · Vault
        </p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-4xl">
          Multi-chamber teams, roles &amp; data security
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[var(--ink-secondary)]">
          Whether you are a solo practitioner or a multi-partner firm managing
          hundreds of units, Deedly enforces strict role boundaries and
          chamber-level database isolation.
        </p>
      </header>

      <section className="space-y-4">
        <h2 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
          Four chamber roles (customizable per firm)
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[
            {
              role: "Principal Counsel",
              desc: "Full chamber authority. Exclusively controls Chamber Settings, Team & Role Permissions, and Payment/Payout Reversals. Can approve & record 1-step landlord payouts and notices.",
            },
            {
              role: "Associate",
              desc: "Manages landlords, properties, units, leases, rent logging, private vault deeds, and statutory notice verification & service.",
            },
            {
              role: "Clerk / Litigation Officer",
              desc: "Day-to-day portfolio entry, rent receipt logging, drafting notices for Counsel verification, and uploading proofs of service.",
            },
            {
              role: "Accountant",
              desc: "Focused on rent logging, property expenses, client remittances, financial vault documents, and CSV audit exports — without access to private title deeds unless granted.",
            },
          ].map((item) => (
            <div
              key={item.role}
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-4"
            >
              <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
                {item.role}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
        <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
          Principals can fine-tune what Associates, Clerks, and Accountants can
          do under <em>Settings → Team &amp; roles → Role permissions</em>{" "}
          without affecting any other chamber.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
          Multi-chamber switching &amp; instant revocation
        </h2>
        <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
          An external accountant or counsel who works with multiple law firms
          uses a single Deedly login and switches chambers from the sidebar
          switcher. When a Principal revokes a team member&apos;s access, their
          membership is deactivated immediately — if they have no other active
          chambers, they are redirected to an access-revoked screen on their
          very next request.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
          Database isolation, 2FA &amp; private Document Vault
        </h2>
        <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-[var(--ink-secondary)]">
          <li>
            <strong className="text-[var(--ink-primary)]">
              PostgreSQL Row-Level Security (RLS):
            </strong>{" "}
            Every chamber table is strictly tenant-scoped at the database layer
            with composite foreign keys, preventing cross-chamber data leakage.
          </li>
          <li>
            <strong className="text-[var(--ink-primary)]">
              Two-Factor Authentication (2FA):
            </strong>{" "}
            Any user can enable TOTP authenticator app 2FA with downloadable
            recovery codes under <em>My account</em>.
          </li>
          <li>
            <strong className="text-[var(--ink-primary)]">
              Private Document Vault:
            </strong>{" "}
            Title deeds, Powers of Attorney, survey plans, tenancy agreements,
            and proofs of service are never publicly accessible — every view
            generates a 90-second signed link and writes an entry to the
            append-only audit log.
          </li>
        </ul>
      </section>

      <nav
        aria-label="Guide pagination"
        className="flex items-center justify-between border-t border-[var(--border-hairline)] pt-6 text-xs font-semibold"
      >
        <Link
          href="/docs/statutory-notices"
          className="inline-flex items-center gap-1.5 text-[var(--ink-secondary)] hover:text-[var(--accent-chambers)]"
        >
          <ArrowLeft size={13} weight="bold" />
          <span>Statutory notices</span>
        </Link>
        <Link
          href="/docs/faq"
          className="inline-flex items-center gap-1.5 text-[var(--accent-chambers)] hover:underline"
        >
          <span>Frequently asked questions</span>
          <ArrowRight size={13} weight="bold" />
        </Link>
      </nav>
    </div>
  );
}
