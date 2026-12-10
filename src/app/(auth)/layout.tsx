import { ArrowLeft, SealCheck } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { DeedlyLogo } from "@/components/brand/deedly-logo";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-[#113A2F] lg:grid lg:grid-cols-[minmax(430px,46%)_1fr] lg:bg-white">
      {/* Desktop Architectural Folio Brand Panel */}
      <aside
        className="relative hidden flex-col justify-between overflow-hidden bg-[#113A2F] px-10 py-10 text-white lg:sticky lg:top-0 lg:flex lg:h-dvh xl:px-14"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.035) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      >
        <div className="relative z-10 flex items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center">
            <DeedlyLogo variant="full" theme="inverted" />
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-100/70 transition-colors hover:text-white"
          >
            <ArrowLeft size={13} weight="bold" />
            <span>Back to home</span>
          </Link>
        </div>

        {/* Centerpiece: Editorial Headline + Tactile Chambers Ledger Specimen */}
        <div className="relative z-10 my-auto py-8">
          <div className="h-0.5 w-10 bg-[#C99A3B]" />
          <h2 className="mt-5 max-w-md font-display text-[32px] leading-[1.12] font-medium tracking-[-0.02em] text-white xl:text-[36px]">
            Every naira, deed, and notice accounted for.
          </h2>
          <p className="mt-3.5 max-w-md text-sm leading-relaxed text-emerald-100/75">
            A calm, trust-isolated property and tenancy ledger built for
            Nigerian legal chambers.
          </p>

          <div className="mt-8 overflow-hidden rounded-xl border border-white/12 bg-[#0C2B23]/85 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <span className="text-[11px] font-medium tracking-wide text-emerald-100/80">
                Client Trust Ledger
              </span>
              <span className="rounded-full border border-[#C99A3B]/40 bg-[#C99A3B]/15 px-2.5 py-0.5 text-[10px] font-semibold text-[#E2BC6B]">
                RPC Rule 23
              </span>
            </div>

            <div className="divide-y divide-white/8 px-4">
              <div className="flex items-start justify-between gap-3 py-3.5">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-white">
                    Rent received · Flat 2A, Ikoyi
                  </p>
                  <p className="mt-0.5 text-[11px] text-emerald-100/65">
                    ₦4,050,000 Landlord funds · ₦450,000 Fee
                  </p>
                </div>
                <span className="shrink-0 font-mono text-xs font-medium tabular-nums text-emerald-200">
                  +₦4,500,000
                </span>
              </div>

              <div className="flex items-start justify-between gap-3 py-3.5">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-white">
                    Notice to Quit · Stage 1
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] text-emerald-100/65">
                    <SealCheck
                      size={12}
                      weight="fill"
                      className="shrink-0 text-[#E2BC6B]"
                    />
                    <span>Approved by Counsel · Lagos Tenancy Law</span>
                  </p>
                </div>
                <span className="shrink-0 rounded-md border border-white/12 bg-white/6 px-2 py-0.5 font-mono text-[11px] tabular-nums text-emerald-100/85">
                  31 Dec 2026
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between gap-4 border-t border-white/10 pt-5 text-xs text-emerald-100/60">
          <span>Free &amp; open source (MIT)</span>
          <Link
            href="/docs"
            className="font-medium text-emerald-100/80 transition-colors hover:text-white hover:underline"
          >
            User guide
          </Link>
        </div>
      </aside>

      {/* Mobile Full-Bleed Deep Forest Header */}
      <header
        className="bg-[#113A2F] px-5 pt-5 pb-9 text-white lg:hidden"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.035) 1px, transparent 1px)",
          backgroundSize: "40px 40px",
        }}
      >
        <div className="mx-auto max-w-[440px]">
          <div className="flex items-center justify-between gap-3">
            <Link href="/" className="inline-flex items-center">
              <DeedlyLogo variant="compact" theme="inverted" />
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-100/80 hover:text-white"
            >
              <ArrowLeft size={12} weight="bold" />
              <span>Home</span>
            </Link>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-emerald-100/75">
            Fiduciary property &amp; tenancy workspace for legal chambers.
          </p>
        </div>
      </header>

      {/* Form Stage: Edge-to-Edge White Sheet (Mobile) / Open White Canvas (Desktop) */}
      <div className="-mt-4 flex flex-1 flex-col rounded-t-2xl bg-white px-5 pt-7 pb-8 lg:mt-0 lg:min-h-dvh lg:rounded-none lg:px-10 lg:py-0">
        {/* Desktop Quiet Top Utility Bar */}
        <div className="hidden items-center justify-end gap-5 pt-7 text-xs text-[var(--ink-muted)] lg:flex">
          <Link
            href="/docs"
            className="transition-colors hover:text-[var(--ink-primary)] hover:underline"
          >
            User guide
          </Link>
          <Link
            href="/"
            className="transition-colors hover:text-[var(--ink-primary)] hover:underline"
          >
            Back to site
          </Link>
        </div>

        {/* Form Column (Top-aligned on mobile for keyboard comfort, centered on desktop) */}
        <main className="mx-auto w-full max-w-[440px] flex-1 lg:flex lg:items-center lg:py-10">
          <div className="w-full">{children}</div>
        </main>

        {/* Quiet Legal Footer */}
        <footer className="mt-8 flex items-center justify-center gap-5 border-t border-[var(--border-hairline)] pt-5 text-xs text-[var(--ink-muted)] lg:mt-0 lg:border-t-0 lg:pt-0 lg:pb-7">
          <Link
            href="/docs"
            className="hover:text-[var(--ink-primary)] hover:underline lg:hidden"
          >
            User guide
          </Link>
          <Link
            href="/privacy"
            className="hover:text-[var(--ink-primary)] hover:underline"
          >
            Privacy Policy
          </Link>
          <Link
            href="/terms"
            className="hover:text-[var(--ink-primary)] hover:underline"
          >
            Terms of Use
          </Link>
        </footer>
      </div>
    </div>
  );
}
