import {
  ArrowLeft,
  ArrowRight,
  Buildings,
  Plus,
} from "@phosphor-icons/react/dist/ssr";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionLink } from "@/components/layout/nav-feedback";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { CollapsibleSection, PageReveal } from "@/components/ui/motion";
import { withChamberContext } from "@/db";
import { clients, properties } from "@/db/schema";
import { formatBpsAsPercent, formatMinorUnits } from "@/lib/money";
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
  const canPrepareRemittance = hasPermission(ctx.role, "remittance:prepare");

  const data = await withChamberContext(ctx.chamber.id, async (tx) => {
    const [[client], clientProperties, trustRows] = await Promise.all([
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
      tx.execute<{ currency: string; net_trust_balance_minor: string }>(sql`
        SELECT currency, COALESCE(net_trust_balance_minor, 0)::text AS net_trust_balance_minor
        FROM v_client_trust_balances
        WHERE chamber_id = ${ctx.chamber.id}::uuid
          AND client_id = ${clientId}::uuid
      `),
    ]);

    return { client, clientProperties, trustRows };
  });

  if (!data.client) {
    notFound();
  }

  const effectiveBps =
    data.client.customCommissionBps ?? ctx.chamber.defaultCommissionBps;
  const primaryTrust = data.trustRows[0];
  const primaryTrustBalance = primaryTrust
    ? BigInt(primaryTrust.net_trust_balance_minor)
    : 0n;
  const primaryTrustCurrency = (
    primaryTrust?.currency ??
    data.client.preferredCurrency ??
    ctx.chamber.defaultCurrency
  ).trim();

  return (
    <PageReveal className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-hairline)] pb-5 sm:flex-row sm:items-end">
        <div>
          <Link
            href="/clients"
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
          >
            <ArrowLeft size={12} weight="bold" />
            <span>Clients</span>
          </Link>
          <h1 className="mt-1.5 font-display text-2xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)] sm:text-[26px]">
            {data.client.fullName}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[var(--ink-secondary)]">
            <Badge tone="neutral">
              {data.client.clientType.replaceAll("_", " ")}
            </Badge>
            <span className="tabular-nums">{data.client.phone}</span>
            {data.client.bankName ? (
              <span className="tabular-nums">
                · Payout: {data.client.bankName} (
                {maskAccountNumber(data.client.accountNumber)})
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canPrepareRemittance && primaryTrustBalance > 0n ? (
            <ActionLink
              href={`/remittances/new?clientId=${data.client.id}&currency=${primaryTrustCurrency}`}
              variant="brass"
              size="sm"
            >
              <span>Prepare remittance</span>
              <ArrowRight size={13} weight="bold" />
            </ActionLink>
          ) : null}
          {canWrite ? (
            <ActionLink
              href={`/properties/new?clientId=${data.client.id}`}
              size="sm"
            >
              <Plus size={14} weight="bold" />
              <span>Add property</span>
            </ActionLink>
          ) : null}
        </div>
      </div>

      {/* Fiduciary Client Overview Strip */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-4 shadow-[var(--shadow-card)]">
          <p className="text-xs text-[var(--ink-secondary)]">
            Managed properties
          </p>
          <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-[var(--ink-primary)]">
            {data.clientProperties.length}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-4 shadow-[var(--shadow-card)]">
          <p className="text-xs text-[var(--ink-secondary)]">
            Management commission
          </p>
          <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-[var(--ink-primary)]">
            {formatBpsAsPercent(effectiveBps)}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
            {data.client.customCommissionBps != null
              ? "Custom client override"
              : "Chamber default"}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--accent-brass-border)] bg-[var(--surface-ledger)] p-4 shadow-[var(--shadow-card)]">
          <p className="text-xs text-[var(--ink-secondary)]">
            Unremitted trust balance
          </p>
          <p
            className={`mt-1 font-display text-2xl font-semibold tabular-nums ${
              primaryTrustBalance < 0n
                ? "text-[var(--status-overdue-fg)]"
                : "text-[var(--accent-chambers)]"
            }`}
          >
            {formatMinorUnits(primaryTrustBalance, primaryTrustCurrency)}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
            {primaryTrustBalance > 0n
              ? "Available for landlord remittance"
              : primaryTrustBalance < 0n
                ? "Property expense deficit carried forward"
                : "Settled to zero"}
          </p>
        </div>
      </section>

      {/* Owned Properties */}
      <section className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] shadow-[var(--shadow-card)]">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-4">
          <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
            Properties ({data.clientProperties.length})
          </h2>
          {canWrite && data.clientProperties.length > 0 ? (
            <Link
              href={`/properties/new?clientId=${data.client.id}`}
              className="text-xs font-semibold text-[var(--accent-chambers)] hover:underline"
            >
              + Add another property
            </Link>
          ) : null}
        </div>
        {data.clientProperties.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<Buildings size={22} weight="regular" />}
              title={`Register ${data.client.fullName}'s first property`}
              description="Next step: Add a building, plaza, duplex, or land parcel so you can define rentable units and assign tenants."
              actionLabel={canWrite ? "Register first property" : undefined}
              actionHref={
                canWrite
                  ? `/properties/new?clientId=${data.client.id}`
                  : undefined
              }
            />
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]">
            {data.clientProperties.map((prop) => (
              <Link
                key={prop.id}
                href={`/properties/${prop.id}`}
                className="flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-[var(--surface-canvas)]/70"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[var(--accent-chambers)]">
                    {prop.title}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-[var(--ink-secondary)]">
                    {prop.addressLine}, {prop.city}, {prop.state}
                  </p>
                </div>
                <Badge tone="neutral">
                  {prop.propertyType.replaceAll("_", " ")}
                </Badge>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Edit Client Profile tucked cleanly out of the way until needed */}
      {canWrite ? (
        <CollapsibleSection
          title="Edit client profile, payout bank & notes"
          description="Update contact details, custom management fee, or bank settlement account."
          badge="Settings"
          defaultOpen={false}
        >
          <ClientForm
            defaultCurrency={ctx.chamber.defaultCurrency}
            initial={data.client}
          />
        </CollapsibleSection>
      ) : null}
    </PageReveal>
  );
}
