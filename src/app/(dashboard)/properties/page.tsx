import { Buildings, Plus } from "@phosphor-icons/react/dist/ssr";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageReveal } from "@/components/ui/motion";
import { withChamberContext } from "@/db";
import { clients, properties, units } from "@/db/schema";
import { hasPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";

export default async function PropertiesPage() {
  const ctx = await requireChamberContext();
  const canWrite = hasPermission(ctx.role, "property:write");

  const rows = await withChamberContext(ctx.chamber.id, async (tx) => {
    return tx
      .select({
        id: properties.id,
        title: properties.title,
        propertyType: properties.propertyType,
        city: properties.city,
        state: properties.state,
        lga: properties.lga,
        titleDocumentType: properties.titleDocumentType,
        clientName: clients.fullName,
        clientId: clients.id,
        unitCount: sql<number>`COUNT(${units.id})::int`,
      })
      .from(properties)
      .innerJoin(
        clients,
        and(
          eq(clients.id, properties.clientId),
          eq(clients.chamberId, properties.chamberId),
        ),
      )
      .leftJoin(
        units,
        and(
          eq(units.propertyId, properties.id),
          eq(units.chamberId, properties.chamberId),
          isNull(units.archivedAt),
        ),
      )
      .where(
        and(eq(properties.chamberId, ctx.chamber.id), isNull(properties.archivedAt)),
      )
      .groupBy(properties.id, clients.id)
      .orderBy(desc(properties.createdAt));
  });

  return (
    <PageReveal className="space-y-6">
      <div className="flex flex-col justify-between gap-3 border-b border-[var(--border-hairline)] pb-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)] sm:text-[26px]">
            Properties
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Managed real estate assets, title metadata, and rentable units.
          </p>
        </div>
        {canWrite ? (
          <Link
            href="/properties/new"
            className="inline-flex h-9.5 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-chambers)] px-4 text-sm font-medium text-white shadow-[0_1px_2px_rgba(14,27,23,0.18)] transition-all hover:bg-[var(--accent-chambers-hover)] active:scale-[0.985]"
          >
            <Plus size={15} weight="bold" />
            Add property
          </Link>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<Buildings size={22} weight="regular" />}
          title="No properties registered yet"
          description="Register a client's building, plaza, duplex, or land parcel to define rentable units and track tenancies."
          actionLabel={canWrite ? "Add property" : undefined}
          actionHref={canWrite ? "/properties/new" : undefined}
        />
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {rows.map((prop) => (
              <Link
                key={prop.id}
                href={`/properties/${prop.id}`}
                className="block rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-4 shadow-[var(--shadow-card)] transition-colors hover:border-[var(--border-strong)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--accent-chambers)]">
                      {prop.title}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                      {prop.city}, {prop.state}
                      {prop.lga ? ` (${prop.lga})` : ""}
                    </p>
                  </div>
                  <Badge tone="neutral">
                    {prop.propertyType.replaceAll("_", " ")}
                  </Badge>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-[var(--border-hairline)] pt-2.5 text-xs text-[var(--ink-secondary)]">
                  <span className="truncate">Owner: {prop.clientName}</span>
                  <span className="shrink-0 tabular-nums font-semibold text-[var(--ink-primary)]">
                    {prop.unitCount} unit{prop.unitCount === 1 ? "" : "s"}
                  </span>
                </div>
              </Link>
            ))}
          </div>

          {/* Desktop Ledger Table */}
          <div className="hidden overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] shadow-[var(--shadow-card)] md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-xs font-medium text-[var(--ink-secondary)]">
                  <th className="px-4 py-3">Property</th>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3 text-right">Units</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {rows.map((prop) => (
                  <tr
                    key={prop.id}
                    className="transition-colors hover:bg-[var(--surface-canvas)]/70"
                  >
                    <td className="px-4 py-3.5">
                      <Link
                        href={`/properties/${prop.id}`}
                        className="font-medium text-[var(--accent-chambers)] hover:underline"
                      >
                        {prop.title}
                      </Link>
                      <div className="mt-1">
                        <Badge tone="neutral">
                          {prop.propertyType.replaceAll("_", " ")}
                        </Badge>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-[var(--ink-secondary)]">
                      <Link
                        href={`/clients/${prop.clientId}`}
                        className="hover:text-[var(--ink-primary)] hover:underline"
                      >
                        {prop.clientName}
                      </Link>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[var(--ink-secondary)]">
                      {prop.city}, {prop.state}
                      {prop.lga ? ` (${prop.lga} LGA)` : ""}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[var(--ink-secondary)]">
                      {prop.titleDocumentType || "—"}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums font-semibold text-[var(--ink-primary)]">
                      {prop.unitCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </PageReveal>
  );
}
