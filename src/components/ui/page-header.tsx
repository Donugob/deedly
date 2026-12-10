import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import type { ReactNode } from "react";

export function PageHeader({
  backHref,
  backLabel,
  title,
  badge,
  subtitle,
  actions,
}: {
  backHref?: string;
  backLabel?: string;
  title: ReactNode;
  badge?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-col justify-between gap-4 border-b border-[var(--border-hairline)] pb-5 sm:flex-row sm:items-end">
      <div className="min-w-0">
        {backHref && backLabel ? (
          <Link
            href={backHref}
            className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-primary)]"
          >
            <ArrowLeft size={13} weight="bold" />
            <span>{backLabel}</span>
          </Link>
        ) : null}
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[28px]">
            {title}
          </h1>
          {badge}
        </div>
        {subtitle ? (
          <div className="mt-1 text-sm text-[var(--ink-secondary)]">
            {subtitle}
          </div>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
          {actions}
        </div>
      ) : null}
    </header>
  );
}
