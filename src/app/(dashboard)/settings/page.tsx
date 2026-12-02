import { getSupportUrl } from "@/lib/env";
import { hasPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { ChamberSettingsForm } from "@/modules/chambers/settings-form";

export default async function SettingsPage() {
  const ctx = await requireChamberContext();
  const canManage = hasPermission(ctx.role, "chamber:manage");
  const supportUrl = getSupportUrl();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="border-b border-[var(--border-hairline)] pb-4">
        <h1 className="text-xl font-semibold tracking-tight text-[var(--ink-primary)]">
          Chamber settings
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
          Letterhead branding, client trust bank account, and default commission
          rules.
        </p>
      </div>

      <section className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-6">
        <ChamberSettingsForm chamber={ctx.chamber} readOnly={!canManage} />
      </section>

      <section className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-5">
        <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
          Open source &amp; community support
        </h2>
        <p className="mt-1 text-xs text-[var(--ink-secondary)]">
          Deedly is free and open source under the MIT License — with no unit
          caps or seat paywalls.
        </p>
        {supportUrl ? (
          <div className="mt-3">
            <a
              href={supportUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center rounded-md border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)]"
            >
              Support Deedly via Paystack
            </a>
          </div>
        ) : null}
      </section>
    </div>
  );
}
