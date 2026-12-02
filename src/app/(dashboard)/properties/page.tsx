import { and, desc, eq, isNull, sql } from "drizzle-orm";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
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
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 border-b border-[var(--border-hairline)] pb-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--ink-primary)]">
            Properties
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Managed real estate assets, title metadata, and rentable units.
          </p>
        </div>
        {canWrite ? (
          <Link
            href="/properties/new"
            className="inline-flex h-9 items-center justify-center rounded-md bg-[var(--accent-chambers)] px-4 text-sm font-medium text-white hover:bg-[var(--accent-chambers-hover)]"
          >
            Add property
          </Link>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="No properties registered yet"
          description="Register a client's building, plaza, duplex, or land parcel to define rentable units and track tenancies."
          actionLabel={canWrite ? "Add property" : undefined}
          actionHref={canWrite ? "/properties/new" : undefined}
        />
      ) : (
        <div className="overflow-x-auto rounded-md border border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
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
                <tr key={prop.id} className="hover:bg-[var(--surface-canvas)]/70">
                  <td className="px-4 py-3">
                    <Link
                      href={`/properties/${prop.id}`}
                      className="font-medium text-[var(--accent-chambers)] hover:underline"
                    >
                      {prop.title}
                    </Link>
                    <div className="mt-0.5">
                      <Badge tone="neutral">
                        {prop.propertyType.replaceAll("_", " ")}
                      </Badge>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-[var(--ink-secondary)]">
                    <Link href={`/clients/${prop.clientId}`} className="hover:underline">
                      {prop.clientName}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-xs text-[var(--ink-secondary)]">
                    {prop.city}, {prop.state}
                    {prop.lga ? ` (${prop.lga} LGA)` : ""}
                  </td>
                  <td className="px-4 py-3 text-xs text-[var(--ink-secondary)]">
                    {prop.titleDocumentType || "—"}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums font-medium text-[var(--ink-primary)]">
                    {prop.unitCount}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
