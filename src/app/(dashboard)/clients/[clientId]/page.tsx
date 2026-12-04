import { and, desc, eq, isNull } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { withChamberContext } from "@/db";
import { clients, properties } from "@/db/schema";
import { formatBpsAsPercent } from "@/lib/money";
import { maskAccountNumber } from "@/lib/pii";
import { hasPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { ClientForm } from "@/modules/clients/client-form";

export default async function ClientDetailPage({
  params,
}: {
  params: Promise<{ clientId: string }>;
}) {
  const { clientId } = await params;
  const ctx = await requireChamberContext();
  const canWrite = hasPermission(ctx.role, "client:write");

  const data = await withChamberContext(ctx.chamber.id, async (tx) => {
    const [[client], clientProperties] = await Promise.all([
      tx
        .select()
        .from(clients)
        .where(
          and(
            eq(clients.id, clientId),
            eq(clients.chamberId, ctx.chamber.id),
            isNull(clients.archivedAt),
          ),
        )
        .limit(1),
      tx
        .select()
        .from(properties)
        .where(
          and(
            eq(properties.clientId, clientId),
            eq(properties.chamberId, ctx.chamber.id),
            isNull(properties.archivedAt),
          ),
        )
        .orderBy(desc(properties.createdAt)),
    ]);

    return { client, clientProperties };
  });

  if (!data.client) {
    notFound();
  }

  const effectiveBps =
    data.client.customCommissionBps ?? ctx.chamber.defaultCommissionBps;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 border-b border-[var(--border-hairline)] pb-4 sm:flex-row sm:items-end">
        <div>
          <Link
            href="/clients"
            className="text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
          >
            Clients
          </Link>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)] sm:text-[26px]">
            {data.client.fullName}
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[var(--ink-secondary)]">
            <Badge tone="neutral">{data.client.clientType}</Badge>
            <span className="tabular-nums">
              Management fee: {formatBpsAsPercent(effectiveBps)}
            </span>
            <span>Currency: {data.client.preferredCurrency}</span>
            {data.client.bankName ? (
              <span className="tabular-nums">
                Payout: {data.client.bankName} ({maskAccountNumber(data.client.accountNumber)})
              </span>
            ) : null}
          </div>
        </div>

        {canWrite ? (
          <Link
            href={`/properties/new?clientId=${data.client.id}`}
            className="inline-flex h-9 items-center justify-center rounded-md bg-[var(--accent-chambers)] px-4 text-sm font-medium text-white hover:bg-[var(--accent-chambers-hover)]"
          >
            Add property
          </Link>
        ) : null}
      </div>

      {/* Owned Properties */}
      <section className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
        <div className="border-b border-[var(--border-hairline)] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
            Properties ({data.clientProperties.length})
          </h2>
        </div>
        {data.clientProperties.length === 0 ? (
          <p className="px-5 py-6 text-sm text-[var(--ink-secondary)]">
            No properties registered for this client yet.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]">
            {data.clientProperties.map((prop) => (
              <div
                key={prop.id}
                className="flex items-center justify-between gap-4 px-5 py-3.5"
              >
                <div>
                  <Link
                    href={`/properties/${prop.id}`}
                    className="text-sm font-medium text-[var(--accent-chambers)] hover:underline"
                  >
                    {prop.title}
                  </Link>
                  <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                    {prop.addressLine}, {prop.city}, {prop.state}
                  </p>
                </div>
                <Badge tone="neutral">{prop.propertyType.replaceAll("_", " ")}</Badge>
              </div>
            ))}
          </div>
        )}
      </section>

      {canWrite ? (
        <section className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-6">
          <h2 className="mb-4 text-sm font-semibold text-[var(--ink-primary)]">
            Edit client profile
          </h2>
          <ClientForm
            defaultCurrency={ctx.chamber.defaultCurrency}
            initial={data.client}
          />
        </section>
      ) : null}
    </div>
  );
}
