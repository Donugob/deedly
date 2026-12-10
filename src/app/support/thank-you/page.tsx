import { ArrowLeft, Heart } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { DeedlyLogo } from "@/components/brand/deedly-logo";
import {
  formatSupportDisplayAmount,
  SUPPORT_CURRENCIES,
  type SupportCurrency,
} from "@/lib/bachs";
import { getSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "Thank You for Supporting Deedly",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function SupportThankYouPage({
  searchParams,
}: {
  searchParams: Promise<{ amount?: string; currency?: string }>;
}) {
  const { amount, currency } = await searchParams;
  const session = await getSession();
  const isSignedIn = Boolean(session?.user);

  let formattedContribution: string | null = null;
  if (
    amount &&
    currency &&
    (SUPPORT_CURRENCIES as readonly string[]).includes(currency)
  ) {
    const num = Number(amount);
    if (Number.isFinite(num) && num > 0) {
      formattedContribution = formatSupportDisplayAmount(
        num,
        currency as SupportCurrency,
      );
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--surface-canvas)] px-4 py-12">
      <div className="w-full max-w-md space-y-6 text-center">
        <div className="flex justify-center">
          <Link href={isSignedIn ? "/dashboard" : "/"}>
            <DeedlyLogo variant="full" />
          </Link>
        </div>

        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-7 shadow-[var(--shadow-card)] sm:p-8">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)] text-[var(--accent-brass)]">
            <Heart size={24} weight="fill" />
          </span>

          <h1 className="mt-4 font-display text-2xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)]">
            Thank you for supporting Deedly
          </h1>

          <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-secondary)]">
            {formattedContribution ? (
              <>
                Your voluntary contribution of{" "}
                <strong className="font-semibold tabular-nums text-[var(--ink-primary)]">
                  {formattedContribution}
                </strong>{" "}
                directly helps cover hosting, backups, email infrastructure, and
                ongoing improvements so Deedly stays free and open source for
                Nigerian legal chambers.
              </>
            ) : (
              <>
                Your voluntary contribution directly helps cover hosting,
                backups, email infrastructure, and ongoing improvements so
                Deedly stays free and open source for Nigerian legal chambers.
              </>
            )}
          </p>

          <div className="mt-6">
            <Link
              href={isSignedIn ? "/dashboard" : "/"}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent-chambers)] px-5 text-sm font-medium text-white transition-colors hover:bg-[var(--accent-chambers-hover)]"
            >
              <ArrowLeft size={15} weight="bold" />
              <span>
                {isSignedIn ? "Return to dashboard" : "Return to Deedly"}
              </span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
