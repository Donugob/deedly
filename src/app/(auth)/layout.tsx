import { Gavel, LockKey, Scales } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { DeedlyLogo } from "@/components/brand/deedly-logo";
import { PageReveal } from "@/components/ui/motion";

const PILLARS = [
  {
    icon: Scales,
    title: "Trust-isolated ledger",
    text: "Keep landlord rent, management fees, service charges, and caution deposits strictly ring-fenced.",
  },
  {
    icon: Gavel,
    title: "Nigerian statutory notice engine",
    text: "Calculate clear notice cutoffs across Lagos and classic jurisdictions with Counsel verification guards.",
  },
  {
    icon: LockKey,
    title: "Private audited document vault",
    text: "Store title deeds, tenancy agreements, and proofs of service with 90-second signed access trails.",
  },
];

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[var(--surface-canvas)] lg:grid lg:grid-cols-[440px_1fr]">
      {/* Sovereign Chambers Brand Showcase Panel (Desktop) */}
      <aside className="bg-chambers-grid hidden flex-col justify-between px-10 py-10 text-white lg:flex">
        <div>
          <Link href="/" className="inline-flex items-center">
            <DeedlyLogo variant="full" theme="inverted" />
          </Link>

          <div className="mt-14">
            <div className="mb-4 h-0.5 w-10 rounded-full bg-[#C99A3B]" />
            <h2 className="font-display text-3xl leading-[1.18] font-medium tracking-[-0.01em] text-white">
              Fiduciary discipline for modern legal chambers.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-emerald-100/80">
              Manage landlord portfolios, statutory recovery timelines, client
              remittance statements, and private legal instruments from one calm
              ledger.
            </p>
          </div>

          <ul className="mt-10 space-y-5">
            {PILLARS.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.title} className="flex items-start gap-3.5">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/8 text-[#E2BC6B]">
                    <Icon size={17} weight="regular" />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-white">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-emerald-100/70">
                      {item.text}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <p className="border-t border-white/12 pt-5 text-xs text-emerald-100/60">
          Open-source MIT software · Built for Nigerian property &amp; tenancy
          practice.
        </p>
      </aside>

      {/* Form Stage */}
      <div className="flex min-h-screen flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-[460px]">
          <div className="mb-6 lg:hidden">
            <Link href="/" className="inline-flex items-center">
              <DeedlyLogo variant="full" />
            </Link>
          </div>

          <PageReveal className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-6 shadow-[var(--shadow-card)] sm:p-8">
            {children}
          </PageReveal>
        </div>
      </div>
    </div>
  );
}
