import { and, asc, eq, isNull } from "drizzle-orm";
import { EmptyState } from "@/components/ui/empty-state";
import { withChamberContext } from "@/db";
import { clients } from "@/db/schema";
import { assertPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { PropertyForm } from "@/modules/properties/property-form";

export default async function NewPropertyPage({
  searchParams,
}: {
  searchParams: Promise<{ clientId?: string }>;
}) {
  const { clientId } = await searchParams;
  const ctx = await requireChamberContext();
  assertPermission(ctx.role, "property:write");

  const clientList = await withChamberContext(ctx.chamber.id, async (tx) => {
    return tx
      .select({ id: clients.id, fullName: clients.fullName })
      .from(clients)
      .where(and(eq(clients.chamberId, ctx.chamber.id), isNull(clients.archivedAt)))
      .orderBy(asc(clients.fullName));
  });

  if (clientList.length === 0) {
    return (
      <div className="mx-auto max-w-2xl">
        <EmptyState
          title="Add a client first"
          description="Every property belongs to a client (landlord). Create a client record before registering their property."
          actionLabel="Add client"
          actionHref="/clients/new"
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="border-b border-[var(--border-hairline)] pb-4">
        <h1 className="text-xl font-semibold tracking-tight text-[var(--ink-primary)]">
          Add property
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
          Register a managed asset and its title details. Standalone properties
          automatically receive a default unit.
        </p>
      </div>

      <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-6">
        <PropertyForm clients={clientList} defaultClientId={clientId} />
      </div>
    </div>
  );
}
