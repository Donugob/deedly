import {
  ArrowRight,
  Bank,
  BellRinging,
  Gavel,
} from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { formatDisplayDate } from "@/lib/dates";

export interface PendingReviewItem {
  id: string;
  kind: "NOTICE" | "REMITTANCE";
  title: string;
  subtitle: string;
  badgeLabel: string;
  submittedByLabel: string;
  submittedAtIso: string;
  href: string;
  ctaLabel: string;
  amountFormatted?: string | null;
}

export function PendingReviewsCard({
  items,
}: {
  items: PendingReviewItem[];
}) {
  if (items.length === 0) return null;

  return (
    <section
      aria-label="Items waiting for your review"
      className="overflow-hidden rounded-xl border border-[var(--accent-brass-border)] bg-[var(--surface-ledger)] shadow-[var(--shadow-card)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--accent-brass-border)]/70 bg-[var(--accent-brass-soft)]/70 px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--accent-brass-border)] bg-[var(--surface-ledger)] text-[var(--accent-brass)]">
            <BellRinging size={17} weight="duotone" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
              Waiting for your review ({items.length})
            </h2>
            <p className="text-xs text-[var(--ink-secondary)]">
              Documents and payouts submitted by your team that need your
              approval before going out.
            </p>
          </div>
        </div>
      </div>

      <div className="divide-y divide-[var(--border-hairline)]">
        {items.map((item) => (
          <Link
            key={`${item.kind}-${item.id}`}
            href={item.href}
            className="group flex flex-col justify-between gap-2.5 px-5 py-3.5 transition-colors hover:bg-[var(--surface-canvas)] sm:flex-row sm:items-center"
          >
            <div className="flex min-w-0 items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-[var(--accent-chambers)]">
                {item.kind === "NOTICE" ? (
                  <Gavel size={16} weight="regular" />
                ) : (
                  <Bank size={16} weight="regular" />
                )}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-semibold text-[var(--ink-primary)] group-hover:text-[var(--accent-chambers)]">
                    {item.title}
                  </p>
                  <Badge tone="watch">{item.badgeLabel}</Badge>
                  {item.amountFormatted ? (
                    <span className="text-xs font-semibold tabular-nums text-[var(--ink-primary)]">
                      {item.amountFormatted}
                    </span>
                  ) : null}
                </div>
                <p className="mt-0.5 truncate text-xs text-[var(--ink-secondary)]">
                  {item.subtitle}
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
                  {item.submittedByLabel} ·{" "}
                  <span className="tabular-nums">
                    {formatDisplayDate(item.submittedAtIso)}
                  </span>
                </p>
              </div>
            </div>

            <span className="inline-flex shrink-0 items-center gap-1 self-start rounded-lg border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--accent-chambers)] transition-colors group-hover:border-[var(--accent-chambers)] group-hover:bg-[var(--accent-chambers-soft)] sm:self-center">
              {item.ctaLabel}
              <ArrowRight
                size={13}
                weight="bold"
                className="transition-transform group-hover:translate-x-0.5"
              />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
