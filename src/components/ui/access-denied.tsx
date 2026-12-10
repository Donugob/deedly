import { ArrowLeft, LockKey } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { formatRole } from "@/lib/labels";
import type { ChamberRole } from "@/lib/rbac";

export function AccessDenied({
  role,
  section,
  description,
  backHref = "/dashboard",
  backLabel = "Return to overview",
}: {
  role: ChamberRole;
  section: string;
  description?: string;
  backHref?: string;
  backLabel?: string;
}) {
  const roleLabel = formatRole(role);

  return (
    <div className="mx-auto max-w-lg py-12">
      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-7 text-center shadow-[var(--shadow-card)]">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)] text-[var(--accent-brass)]">
          <LockKey size={22} weight="duotone" />
        </span>
        <h1 className="mt-4 font-display text-xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)]">
          {section} isn&apos;t included in your {roleLabel} access
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
          {description ??
            "If you need access to this area, ask Principal Counsel to enable it for your role under Settings → Team & roles."}
        </p>
        <div className="mt-6 flex justify-center">
          <Link
            href={backHref}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[var(--accent-chambers)] px-4 text-sm font-medium text-white transition-colors hover:bg-[var(--accent-chambers-hover)]"
          >
            <ArrowLeft size={14} weight="bold" />
            <span>{backLabel}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
