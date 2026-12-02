import Link from "next/link";

export function EmptyState({
  title,
  description,
  actionLabel,
  actionHref,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
}) {
  return (
    <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-ledger)] px-6 py-12 text-center">
      <h3 className="text-sm font-semibold text-[var(--ink-primary)]">{title}</h3>
      <p className="mx-auto mt-1.5 max-w-md text-sm text-[var(--ink-secondary)]">
        {description}
      </p>
      {actionLabel && actionHref ? (
        <div className="mt-5">
          <Link
            href={actionHref}
            className="inline-flex h-9 items-center justify-center rounded-md bg-[var(--accent-chambers)] px-4 text-sm font-medium text-white hover:bg-[var(--accent-chambers-hover)]"
          >
            {actionLabel}
          </Link>
        </div>
      ) : null}
    </div>
  );
}
