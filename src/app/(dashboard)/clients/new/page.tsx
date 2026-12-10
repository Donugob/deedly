import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { AccessDenied } from "@/components/ui/access-denied";
import { PageReveal } from "@/components/ui/motion";
import { hasPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { ClientForm } from "@/modules/clients/client-form";

export default async function NewClientPage() {
  const ctx = await requireChamberContext();
  if (!hasPermission(ctx.role, "client:write", ctx.chamber.rolePermissions)) {
    return (
      <AccessDenied
        role={ctx.role}
        section="Adding landlords"
        backHref="/clients"
        backLabel="Back to landlords"
      />
    );
  }

  return (
    <PageReveal className="mx-auto max-w-3xl space-y-6">
      <div className="border-b border-[var(--border-hairline)] pb-4">
        <Link
          href="/clients"
          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
        >
          <ArrowLeft size={12} weight="bold" />
          <span>Clients</span>
        </Link>
        <h1 className="mt-1.5 font-display text-2xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)] sm:text-[26px]">
          Add client
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
          Register a landlord, family estate, or corporate real estate owner.
        </p>
      </div>

      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-6 shadow-[var(--shadow-card)]">
        <ClientForm defaultCurrency={ctx.chamber.defaultCurrency} />
      </div>
    </PageReveal>
  );
}
