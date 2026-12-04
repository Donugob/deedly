import Link from "next/link";
import type { ReactNode } from "react";

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  actionHref,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
}) {
  return (
    <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-ledger)] px-6 py-12 text-center shadow-[var(--shadow-card)]">
      {icon ? (
        <div className="mx-auto mb-3.5 flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--accent-chambers-soft)] text-[var(--accent-chambers)]">
          {icon}
        </div>
      ) : null}
      <h3 className="font-display text-lg font-semibold text-[var(--ink-primary)]">
        {title}
      </h3>
      <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-[var(--ink-secondary)]">
        {description}
      </p>
      {actionLabel && actionHref ? (
        <div className="mt-5">
          <Link
            href={actionHref}
            className="inline-flex h-9.5 items-center justify-center rounded-lg bg-[var(--accent-chambers)] px-4 text-sm font-medium text-white shadow-[0_1px_2px_rgba(14,27,23,0.18)] transition-all hover:bg-[var(--accent-chambers-hover)] active:scale-[0.985]"
          >
            {actionLabel}
          </Link>
        </div>
      ) : null}
    </div>
  );
}
