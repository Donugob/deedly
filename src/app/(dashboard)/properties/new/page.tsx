import { ArrowLeft, UsersThree } from "@phosphor-icons/react/dist/ssr";
import { and, asc, eq, isNull } from "drizzle-orm";
import Link from "next/link";
import { AccessDenied } from "@/components/ui/access-denied";
import { EmptyState } from "@/components/ui/empty-state";
import { PageReveal } from "@/components/ui/motion";
import { withChamberContext } from "@/db";
import { clients } from "@/db/schema";
import { hasPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { PropertyForm } from "@/modules/properties/property-form";

export default async function NewPropertyPage({
  searchParams,
}: {
  searchParams: Promise<{ clientId?: string }>;
}) {
  const { clientId } = await searchParams;
  const ctx = await requireChamberContext();
  if (!hasPermission(ctx.role, "property:write", ctx.chamber.rolePermissions)) {
    return (
      <AccessDenied
        role={ctx.role}
        section="Adding properties"
        backHref="/properties"
        backLabel="Back to properties"
      />
    );
  }
  const canWriteClient = hasPermission(
    ctx.role,
    "client:write",
    ctx.chamber.rolePermissions,
  );

  const clientList = await withChamberContext(ctx.chamber.id, async (tx) => {
    return tx
      .select({ id: clients.id, fullName: clients.fullName })
      .from(clients)
      .where(
        and(eq(clients.chamberId, ctx.chamber.id), isNull(clients.archivedAt)),
      )
      .orderBy(asc(clients.fullName));
  });

  if (clientList.length === 0) {
    return (
      <PageReveal className="mx-auto max-w-2xl">
        <EmptyState
          icon={<UsersThree size={22} weight="regular" />}
          title="Add a client first"
          description="Every property belongs to a landlord client. Register your first client record before adding their property."
          actionLabel={canWriteClient ? "Add first landlord" : undefined}
          actionHref={canWriteClient ? "/clients/new" : undefined}
        />
      </PageReveal>
    );
  }

  return (
    <PageReveal className="mx-auto max-w-3xl space-y-6">
      <div className="border-b border-[var(--border-hairline)] pb-4">
        <Link
          href="/properties"
          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
        >
          <ArrowLeft size={12} weight="bold" />
          <span>Properties</span>
        </Link>
        <h1 className="mt-1.5 font-display text-2xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)] sm:text-[26px]">
          Add property
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
          Register a managed asset and its title details. Standalone properties
          automatically receive a default unit.
        </p>
      </div>

      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-6 shadow-[var(--shadow-card)]">
        <PropertyForm clients={clientList} defaultClientId={clientId} />
      </div>
    </PageReveal>
  );
}
