import { assertPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { ClientForm } from "@/modules/clients/client-form";

export default async function NewClientPage() {
  const ctx = await requireChamberContext();
  assertPermission(ctx.role, "client:write");

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="border-b border-[var(--border-hairline)] pb-4">
        <h1 className="text-xl font-semibold tracking-tight text-[var(--ink-primary)]">
          Add client
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
          Register a landlord, family estate, or corporate real estate owner.
        </p>
      </div>

      <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-6">
        <ClientForm defaultCurrency={ctx.chamber.defaultCurrency} />
      </div>
    </div>
  );
}
