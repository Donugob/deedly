import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { DeedlyLogo } from "@/components/brand/deedly-logo";
import { SupportTriggerButton } from "@/components/domain/support-deedly-sheet";
import { getSupportUrl, isBachsConfigured } from "@/lib/env";
import { DOC_GUIDES } from "@/lib/seo-content";

export default function DocsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const bachsEnabled = isBachsConfigured();
  const supportUrl = getSupportUrl();

  return (
    <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--ink-primary)]">
      {/* Sticky Editorial Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--surface-ledger)]/94 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Link href="/" className="inline-flex items-center">
              <DeedlyLogo variant="compact" />
            </Link>
            <span className="hidden text-xs font-medium text-[var(--ink-muted)] sm:inline">
              / User Guide
            </span>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="hidden text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] sm:inline"
            >
              Home
            </Link>
            <Link
              href="/sign-in"
              className="text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            >
              Sign in
            </Link>
            <Link
              href="/sign-up"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent-chambers)] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[var(--accent-chambers-hover)]"
            >
              <span>Start workspace</span>
              <ArrowRight size={13} weight="bold" />
            </Link>
          </div>
        </div>
      </header>

      {/* Mobile Horizontal Guide Nav */}
      <nav
        aria-label="Documentation guides"
        className="no-scrollbar flex gap-2 overflow-x-auto border-b border-[var(--border-hairline)] bg-[var(--surface-ledger)] px-4 py-2.5 lg:hidden"
      >
        {DOC_GUIDES.map((guide) => (
          <Link
            key={guide.href}
            href={guide.href}
            className="shrink-0 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--accent-chambers)] hover:text-[var(--accent-chambers)]"
          >
            {guide.shortTitle}
          </Link>
        ))}
      </nav>

      {/* Two-Column Docs Body */}
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[240px_1fr] lg:px-8 lg:py-12">
        <aside className="hidden lg:block">
          <div className="sticky top-24 space-y-6">
            <nav aria-label="Documentation guides" className="space-y-1">
              <p className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                Practice Guides
              </p>
              {DOC_GUIDES.map((guide) => (
                <Link
                  key={guide.href}
                  href={guide.href}
                  className="block rounded-lg px-2.5 py-2 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]"
                >
                  {guide.shortTitle}
                </Link>
              ))}
            </nav>

            <div className="rounded-xl border border-[var(--accent-brass-border)]/80 bg-[var(--accent-brass-soft)]/60 p-4 text-xs">
              <p className="font-semibold text-[var(--ink-primary)]">
                Free &amp; open source
              </p>
              <p className="mt-1 leading-relaxed text-[var(--ink-secondary)]">
                Deedly has no unit limits or seat paywalls. Voluntary support
                keeps hosting and updates running.
              </p>
              <div className="mt-3">
                <SupportTriggerButton
                  standalone
                  bachsEnabled={bachsEnabled}
                  fallbackSupportUrl={supportUrl}
                  returnTo="landing"
                  label="Support Deedly"
                />
              </div>
            </div>
          </div>
        </aside>

        <main className="min-w-0">
          <article className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-6 shadow-[var(--shadow-card)] sm:p-10">
            {children}
          </article>
        </main>
      </div>

      {/* Clean Footer */}
      <footer className="border-t border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 py-8 text-xs text-[var(--ink-secondary)] sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <DeedlyLogo variant="compact" />
            <span className="text-[var(--ink-muted)]">MIT License</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/privacy" className="hover:text-[var(--accent-chambers)] hover:underline">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-[var(--accent-chambers)] hover:underline">
              Terms
            </Link>
            <Link href="/llms.txt" className="hover:text-[var(--accent-chambers)] hover:underline">
              llms.txt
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
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
