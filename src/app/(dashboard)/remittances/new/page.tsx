import { and, asc, eq, isNull } from "drizzle-orm";
import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { withChamberContext } from "@/db";
import { clients } from "@/db/schema";
import { assertPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { RemittanceBuilder } from "@/modules/remittances/remittance-builder";
import { getUnsettledTrustEntries } from "@/modules/remittances/service";

export default async function NewRemittancePage({
  searchParams,
}: {
  searchParams: Promise<{ clientId?: string; currency?: string }>;
}) {
  const ctx = await requireChamberContext();
  assertPermission(ctx.role, "remittance:prepare");

  const { clientId: requestedClientId, currency: requestedCurrency } =
    await searchParams;

  const clientList = await withChamberContext(ctx.chamber.id, (tx) =>
    tx
      .select({
        id: clients.id,
        fullName: clients.fullName,
        preferredCurrency: clients.preferredCurrency,
      })
      .from(clients)
      .where(
        and(eq(clients.chamberId, ctx.chamber.id), isNull(clients.archivedAt)),
      )
      .orderBy(asc(clients.fullName)),
  );

  const selectedClient =
    clientList.find((c) => c.id === requestedClientId) ?? clientList[0] ?? null;
  const currency = (
    requestedCurrency ||
    selectedClient?.preferredCurrency ||
    ctx.chamber.defaultCurrency
  ).trim();

  const unsettled = selectedClient
    ? await withChamberContext(ctx.chamber.id, (tx) =>
        getUnsettledTrustEntries(tx, ctx.chamber.id, selectedClient.id, currency),
      )
    : [];

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border-hairline)] pb-4">
        <Link
          href="/remittances"
          className="text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
        >
          Client remittances
        </Link>
        <h1 className="mt-1 text-xl font-semibold tracking-tight text-[var(--ink-primary)]">
          Prepare client remittance statement
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
          Select a landlord client and pick unsettled trust entries to bundle
          into a serialized settlement statement.
        </p>
      </div>

      {clientList.length === 0 ? (
        <EmptyState
          title="No clients available"
          description="Add a landlord client and log rent payments before preparing a remittance."
          actionLabel="Add client"
          actionHref="/clients/new"
        />
      ) : (
        <>
          {/* Client switcher */}
          <div className="flex flex-wrap items-center gap-2">
            {clientList.map((c) => {
              const active = selectedClient?.id === c.id;
              return (
                <Link
                  key={c.id}
                  href={`/remittances/new?clientId=${c.id}&currency=${c.preferredCurrency.trim()}`}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                    active
                      ? "bg-[var(--accent-chambers)] text-white"
                      : "border border-[var(--border-hairline)] bg-[var(--surface-ledger)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {c.fullName}
                </Link>
              );
            })}
          </div>

          {selectedClient && unsettled.length === 0 ? (
            <EmptyState
              title={`No unsettled ${currency} trust entries for ${selectedClient.fullName}`}
              description="Rent collections, management fees, and property expenses in the LANDLORD_TRUST bucket that have not yet been remitted will appear here."
            />
          ) : selectedClient ? (
            <RemittanceBuilder
              clientId={selectedClient.id}
              clientName={selectedClient.fullName}
              currency={currency}
              entries={unsettled.map((e) => ({
                id: e.id,
                propertyTitle: e.propertyTitle,
                unitLabel: e.unitLabel,
                entryType: e.entryType,
                direction: e.direction,
                currency: e.currency,
                amountMinor: e.amountMinor.toString(),
                receiptNumber: e.receiptNumber,
                expenseInstructionRef: e.expenseInstructionRef,
                description: e.description,
                transactionDate: e.transactionDate,
              }))}
            />
          ) : null}
        </>
      )}
    </div>
  );
}
