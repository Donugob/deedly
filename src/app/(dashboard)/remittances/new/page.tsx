import { ArrowLeft, Bank } from "@phosphor-icons/react/dist/ssr";
import { and, asc, eq, isNull } from "drizzle-orm";
import Link from "next/link";
import { PendingLinkIndicator } from "@/components/layout/nav-feedback";
import { AccessDenied } from "@/components/ui/access-denied";
import { EmptyState } from "@/components/ui/empty-state";
import { PageReveal } from "@/components/ui/motion";
import { withChamberContext } from "@/db";
import { clients } from "@/db/schema";
import { todayIsoUtc } from "@/lib/dates";
import { hasPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { RemittanceBuilder } from "@/modules/remittances/remittance-builder";
import { getUnsettledTrustEntries } from "@/modules/remittances/service";

export default async function NewRemittancePage({
  searchParams,
}: {
  searchParams: Promise<{ clientId?: string; currency?: string }>;
}) {
  const ctx = await requireChamberContext();
  if (
    !hasPermission(ctx.role, "remittance:prepare", ctx.chamber.rolePermissions)
  ) {
    return (
      <AccessDenied
        role={ctx.role}
        section="Preparing landlord payouts"
        backHref="/remittances"
        backLabel="Back to payouts"
      />
    );
  }
  const canApprove = hasPermission(
    ctx.role,
    "remittance:approve",
    ctx.chamber.rolePermissions,
  );

  const { clientId: requestedClientId, currency: requestedCurrency } =
    await searchParams;

  const clientList = await withChamberContext(ctx.chamber.id, (tx) =>
    tx
      .select({
        id: clients.id,
        fullName: clients.fullName,
        preferredCurrency: clients.preferredCurrency,
        bankName: clients.bankName,
        accountNumber: clients.accountNumber,
        accountName: clients.accountName,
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
    <PageReveal className="space-y-6">
      <div className="border-b border-[var(--border-hairline)] pb-5">
        <Link
          href="/remittances"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-primary)]"
        >
          <ArrowLeft size={13} weight="regular" />
          Client remittances
          <PendingLinkIndicator />
        </Link>
        <h1 className="mt-2 font-display text-2xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)] sm:text-[28px]">
          {canApprove
            ? "Record landlord payout"
            : "Prepare client remittance statement"}
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
          {canApprove
            ? "Review collected rent and deductions, enter your bank transfer reference, and issue the paid settlement statement in one step."
            : "Select a landlord client and pick unsettled trust entries to submit a remittance draft for Principal approval."}
        </p>
      </div>

      {clientList.length === 0 ? (
        <EmptyState
          icon={<Bank size={22} weight="regular" />}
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
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "bg-[var(--accent-chambers)] text-white"
                      : "border border-[var(--border-hairline)] bg-[var(--surface-ledger)] text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {c.fullName}
                  <PendingLinkIndicator />
                </Link>
              );
            })}
          </div>

          {selectedClient && unsettled.length === 0 ? (
            <EmptyState
              icon={<Bank size={22} weight="regular" />}
              title={`No unsettled ${currency} trust entries for ${selectedClient.fullName}`}
              description="Collected rent, management fees, and approved property expenses owed to this landlord that have not yet been paid out will appear here."
            />
          ) : selectedClient ? (
            <RemittanceBuilder
              clientId={selectedClient.id}
              clientName={selectedClient.fullName}
              currency={currency}
              canApprove={canApprove}
              todayIso={todayIsoUtc()}
              payoutBank={{
                bankName: selectedClient.bankName,
                accountNumber: selectedClient.accountNumber,
                accountName: selectedClient.accountName,
              }}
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
    </PageReveal>
  );
}
