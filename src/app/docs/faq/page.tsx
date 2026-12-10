import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { JsonLd } from "@/components/seo/json-ld";
import { resolveAppUrl } from "@/lib/email";
import { DEEDLY_FAQS } from "@/lib/seo-content";

export const metadata: Metadata = {
  title: "Frequently Asked Questions",
  description:
    "Answers to common questions from Nigerian legal chambers and property consultants about Deedly's pricing, MIT open-source license, client trust accounting, statutory notices, and NDPA privacy.",
  alternates: { canonical: "/docs/faq" },
};

export default function DocsFaqPage() {
  const appUrl = resolveAppUrl();

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: DEEDLY_FAQS.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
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
        name: "FAQ",
        item: `${appUrl}/docs/faq`,
      },
    ],
  };

  return (
    <div className="space-y-8">
      <JsonLd data={faqJsonLd} />
      <JsonLd data={breadcrumbJsonLd} />

      <header className="border-b border-[var(--border-hairline)] pb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-brass)]">
          User Guide · FAQ
        </p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-4xl">
          Frequently asked questions
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[var(--ink-secondary)]">
          Straight answers on how Deedly works for Nigerian legal chambers,
          property lawyers, and estate managers.
        </p>
      </header>

      <dl className="divide-y divide-[var(--border-hairline)]">
        {DEEDLY_FAQS.map((item) => (
          <div key={item.question} className="py-5 first:pt-0 last:pb-0">
            <dt className="font-display text-lg font-semibold text-[var(--ink-primary)]">
              {item.question}
            </dt>
            <dd className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
              {item.answer}
            </dd>
          </div>
        ))}
      </dl>

      <nav
        aria-label="Guide pagination"
        className="flex items-center justify-between border-t border-[var(--border-hairline)] pt-6 text-xs font-semibold"
      >
        <Link
          href="/docs/team-and-security"
          className="inline-flex items-center gap-1.5 text-[var(--ink-secondary)] hover:text-[var(--accent-chambers)]"
        >
          <ArrowLeft size={13} weight="bold" />
          <span>Teams &amp; security</span>
        </Link>
        <Link
          href="/sign-up"
          className="text-[var(--accent-chambers)] hover:underline"
        >
          Set up your chamber →
        </Link>
      </nav>
    </div>
  );
}
