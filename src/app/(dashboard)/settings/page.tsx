import { SupportTriggerButton } from "@/components/domain/support-deedly-sheet";
import { SettingsNav } from "@/components/layout/settings-nav";
import Link from "next/link";
import {
  canAccessAuditLogs,
  canAccessImport,
  canManageChamber,
  canManageTeam,
} from "@/lib/rbac";
import { getChamberWithBranding, requireChamberContext } from "@/lib/session";
import { ChamberSettingsForm } from "@/modules/chambers/settings-form";

export default async function SettingsPage() {
  const ctx = await requireChamberContext();
  const canManage = canManageChamber(ctx.permissions);
  const fullChamber = await getChamberWithBranding(ctx.chamber);

  return (
    <div className="mx-auto w-full min-w-0 max-w-3xl space-y-6">
      <div className="space-y-4">
        <SettingsNav
          active="profile"
          canManageChamber={canManage}
          canManageTeam={canManageTeam(ctx.permissions)}
          canImport={canAccessImport(ctx.permissions)}
          canReadAudit={canAccessAuditLogs(ctx.permissions)}
        />
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[28px]">
            Chamber settings
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Letterhead branding, rent collection bank account, and default
            management fee rules.
          </p>
        </div>
      </div>

      <section className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-4 sm:p-6">
        <ChamberSettingsForm chamber={fullChamber} readOnly={!canManage} />
      </section>

      <section className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-4 sm:p-5">
        <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
          Open source &amp; community support
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
          Deedly is free and open source under the MIT License — with no unit
          caps or seat paywalls. Voluntary support helps cover hosting, backups,
          email delivery, and ongoing maintenance.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <SupportTriggerButton label="Support Deedly" />
          <Link
            href="/docs"
            className="inline-flex h-9 items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3.5 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]"
          >
            User guide
          </Link>
          <a
            href="https://github.com/Donugob/deedly"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3.5 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]"
          >
            View on GitHub
          </a>
        </div>
      </section>
    </div>
  );
}
