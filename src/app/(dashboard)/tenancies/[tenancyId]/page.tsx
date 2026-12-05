import { and, asc, desc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { WhatsAppShareButton } from "@/components/domain/whatsapp-share-button";
import { Badge } from "@/components/ui/badge";
import { withChamberContext } from "@/db";
import {
  clients,
  ledgerEntries,
  properties,
  rentCycles,
  statutoryNotices,
  tenancies,
  tenants,
  units,
} from "@/db/schema";
import { todayIsoUtc, type NoticePeriodUnit, type TenancyType } from "@/lib/dates";
import { formatMinorUnits } from "@/lib/money";
import { maskIdNumber } from "@/lib/pii";
import { hasPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { calculateNoticeToQuitWindow } from "@/lib/statutory-notices";
import { buildReceiptWhatsAppText } from "@/lib/whatsapp";
import { LogPaymentForm } from "@/modules/ledger/log-payment-form";
import { VoidEntryButton } from "@/modules/ledger/void-entry-button";
import { NoticePanel } from "@/modules/notices/notice-panel";

export default async function TenancyDetailPage({
  params,
}: {
  params: Promise<{ tenancyId: string }>;
}) {
  const { tenancyId } = await params;
  const ctx = await requireChamberContext();
  const canLogPayment = hasPermission(ctx.role, "payment:log");
  const canVoid = hasPermission(ctx.role, "ledger:void");
  const canDraftNotice = hasPermission(ctx.role, "notice:draft");
  const canVerifyNotice = hasPermission(ctx.role, "notice:verify");
  const canServeNotice = hasPermission(ctx.role, "notice:serve");

  const data = await withChamberContext(ctx.chamber.id, async (tx) => {
    const [[row], cycles, entries, notices] = await Promise.all([
      tx
        .select({
          tenancy: tenancies,
          tenant: tenants,
          unit: units,
          property: properties,
          client: clients,
        })
        .from(tenancies)
        .innerJoin(
          tenants,
          and(
            eq(tenants.id, tenancies.tenantId),
            eq(tenants.chamberId, tenancies.chamberId),
          ),
        )
        .innerJoin(
          units,
          and(
            eq(units.id, tenancies.unitId),
            eq(units.chamberId, tenancies.chamberId),
          ),
        )
        .innerJoin(
          properties,
          and(
            eq(properties.id, units.propertyId),
            eq(properties.chamberId, units.chamberId),
          ),
        )
        .innerJoin(
          clients,
          and(
            eq(clients.id, properties.clientId),
            eq(clients.chamberId, properties.chamberId),
          ),
        )
        .where(
          and(
            eq(tenancies.id, tenancyId),
            eq(tenancies.chamberId, ctx.chamber.id),
          ),
        )
        .limit(1),
      tx
        .select()
        .from(rentCycles)
        .where(
          and(
            eq(rentCycles.tenancyId, tenancyId),
            eq(rentCycles.chamberId, ctx.chamber.id),
          ),
        )
        .orderBy(asc(rentCycles.cycleNumber)),
      tx
        .select()
        .from(ledgerEntries)
        .where(
          and(
            eq(ledgerEntries.tenancyId, tenancyId),
            eq(ledgerEntries.chamberId, ctx.chamber.id),
          ),
        )
        .orderBy(desc(ledgerEntries.createdAt)),
      tx
        .select()
        .from(statutoryNotices)
        .where(
          and(
            eq(statutoryNotices.tenancyId, tenancyId),
            eq(statutoryNotices.chamberId, ctx.chamber.id),
          ),
        )
        .orderBy(desc(statutoryNotices.createdAt)),
    ]);

    return { row, cycles, entries, notices };
  });

  if (!data.row) {
    notFound();
  }

  const { tenancy, tenant, unit, property, client } = data.row;
  const effectiveBps =
    client.customCommissionBps ?? ctx.chamber.defaultCommissionBps;

  const reversedEntryIds = new Set(
    data.entries
      .map((e) => e.reversalOfEntryId)
      .filter((id): id is string => Boolean(id)),
  );

  // Sum non-voided rent paid per cycle
  const paidByCycle = new Map<string, bigint>();
  for (const e of data.entries) {
    if (
      e.entryType === "RENT_PAYMENT" &&
      e.rentCycleId &&
      !reversedEntryIds.has(e.id)
    ) {
      paidByCycle.set(
        e.rentCycleId,
        (paidByCycle.get(e.rentCycleId) ?? 0n) + e.amountMinor,
      );
    }
  }

  const openCycle = data.cycles.find(
    (c) => c.status === "OPEN" || c.status === "PARTIALLY_PAID",
  );
  const lastPaidCycle = [...data.cycles]
    .reverse()
    .find((c) => c.status === "PAID" || c.status === "WAIVED");
  const latestRentEntry = data.entries.find(
    (e) => e.entryType === "RENT_PAYMENT" && !reversedEntryIds.has(e.id),
  );
  const remainingDueMinor = openCycle
    ? openCycle.rentDueMinor - (paidByCycle.get(openCycle.id) ?? 0n)
    : tenancy.agreedRentMinor;
  const clampedRemainingDueMinor =
    remainingDueMinor > 0n ? remainingDueMinor : 0n;
  const defaultAmountMajor =
    clampedRemainingDueMinor > 0n
      ? (Number(clampedRemainingDueMinor) / 100).toString()
      : (Number(tenancy.agreedRentMinor) / 100).toString();

  const todayIso = todayIsoUtc();
  const isPaidAhead = Boolean(
    openCycle &&
      lastPaidCycle &&
      openCycle.status === "OPEN" &&
      (paidByCycle.get(openCycle.id) ?? 0n) === 0n &&
      openCycle.periodStart > todayIso,
  );
  const noticeCalc = calculateNoticeToQuitWindow({
    tenancyType: tenancy.tenancyType as TenancyType,
    jurisdictionState: tenancy.jurisdictionState,
    currentCycleStart: tenancy.currentCycleStart,
    currentCycleEnd: tenancy.currentCycleEnd,
    requiresNoticeToQuit: tenancy.requiresNoticeToQuit,
    noticePeriodValue: tenancy.noticePeriodValue,
    noticePeriodUnit: tenancy.noticePeriodUnit as NoticePeriodUnit | null,
    anniversaryRuleApplies: tenancy.anniversaryRuleApplies,
    asOfDate: todayIso,
  });

  const serializedNotices = data.notices.map((n) => ({
    id: n.id,
    tenancyId: n.tenancyId,
    noticeType: n.noticeType as
      | "RENEWAL_DEMAND"
      | "NOTICE_TO_QUIT"
      | "SEVEN_DAY_INTENTION",
    status: n.status as
      | "DRAFT"
      | "SERVED"
      | "EXPIRED"
      | "WAIVED"
      | "SUPERSEDED",
    landlordInstructionRef: n.landlordInstructionRef,
    servedDate: n.servedDate,
    expiresDate: n.expiresDate,
    serviceMethod: n.serviceMethod,
    servedByName: n.servedByName,
    verifiedByCounselId: n.counselVerifiedBy,
    verifiedByCounselAt: n.counselVerifiedAt?.toISOString() ?? null,
    waivedReason: n.waivedReason,
    notes: n.notes,
    createdAt: n.createdAt.toISOString(),
  }));

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border-hairline)] pb-4">
        <Link
          href="/tenancies"
          className="text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
        >
          Tenancies
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-2.5">
          <h1 className="font-display text-2xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)] sm:text-[26px]">
            {tenant.fullName}
          </h1>
          <Badge tone="active">{tenancy.status.replaceAll("_", " ")}</Badge>
          <Badge tone="neutral">{tenancy.tenancyType.replaceAll("_", " ")}</Badge>
        </div>
        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
          {unit.unitLabel},{" "}
          <Link
            href={`/properties/${property.id}`}
            className="font-medium text-[var(--accent-chambers)] hover:underline"
          >
            {property.title}
          </Link>{" "}
          — Landlord:{" "}
          <Link
            href={`/clients/${client.id}`}
            className="font-medium text-[var(--accent-chambers)] hover:underline"
          >
            {client.fullName}
          </Link>
        </p>
      </div>

      {/* Key Tenancy Summary Strip */}
      <section className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-[var(--border-hairline)] bg-[var(--border-hairline)] lg:grid-cols-4">
        <div className="bg-[var(--surface-ledger)] p-4">
          <p className="text-xs text-[var(--ink-secondary)]">Agreed rent</p>
          <p className="mt-1 text-base font-semibold tabular-nums text-[var(--ink-primary)]">
            {formatMinorUnits(tenancy.agreedRentMinor, tenancy.currency)}
          </p>
        </div>
        <div className="bg-[var(--surface-ledger)] p-4">
          <p className="text-xs text-[var(--ink-secondary)]">Current cycle</p>
          <p className="mt-1 text-sm font-semibold tabular-nums text-[var(--ink-primary)]">
            {tenancy.currentCycleStart} to {tenancy.currentCycleEnd}
          </p>
        </div>
        <div className="bg-[var(--surface-ledger)] p-4">
          <p className="text-xs text-[var(--ink-secondary)]">Statutory notice rule</p>
          <p className="mt-1 text-sm font-medium text-[var(--ink-primary)]">
            {tenancy.requiresNoticeToQuit
              ? `${tenancy.noticePeriodValue} ${tenancy.noticePeriodUnit?.toLowerCase()} (${tenancy.jurisdictionState})`
              : "Fixed-term (7-Day Intention only)"}
          </p>
        </div>
        <div className="bg-[var(--surface-ledger)] p-4">
          <p className="text-xs text-[var(--ink-secondary)]">Tenant contact &amp; KYC</p>
          <p className="mt-1 text-xs tabular-nums text-[var(--ink-primary)]">
            {tenant.phone}
          </p>
          <p className="text-xs text-[var(--ink-muted)]">
            {tenant.idType ? `${tenant.idType}: ${maskIdNumber(tenant.idNumber)}` : "ID not recorded"}
          </p>
        </div>
      </section>

      {/* Log Rent Payment Panel */}
      {canLogPayment && openCycle ? (
        <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-5 shadow-[var(--shadow-card)]">
          <LogPaymentForm
            tenancyId={tenancy.id}
            clientId={client.id}
            openCycleId={openCycle.id}
            cycleNumber={openCycle.cycleNumber}
            cycleStatus={openCycle.status as "OPEN" | "PARTIALLY_PAID"}
            remainingDueMinor={clampedRemainingDueMinor.toString()}
            defaultAmountMajor={defaultAmountMajor}
            currency={tenancy.currency}
            commissionBps={effectiveBps}
            chamberName={ctx.chamber.name}
            tenantName={tenant.fullName}
            tenantPhone={tenant.whatsappPhone || tenant.phone}
            propertyTitle={property.title}
            unitLabel={unit.unitLabel}
            periodStart={openCycle.periodStart}
            periodEnd={openCycle.periodEnd}
            isFirstPayment={data.entries.length === 0}
            isPaidAhead={isPaidAhead}
            paidThroughDate={lastPaidCycle?.periodEnd ?? null}
            lastPaidCycleNumber={lastPaidCycle?.cycleNumber ?? null}
            latestReceiptEntryId={latestRentEntry?.id ?? null}
            latestReceiptNumber={latestRentEntry?.receiptNumber ?? null}
          />
        </section>
      ) : null}

      {/* Statutory Notice Engine & Workflow */}
      <NoticePanel
        tenancyId={tenancy.id}
        calculation={noticeCalc}
        notices={serializedNotices}
        canDraft={canDraftNotice}
        canVerify={canVerifyNotice}
        canServe={canServeNotice}
        todayIso={todayIso}
        defaultServerName={ctx.user.name}
      />

      {/* Rent Cycles Table */}
      <section className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
        <div className="border-b border-[var(--border-hairline)] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
            Rent cycles &amp; arrears
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-xs font-medium text-[var(--ink-secondary)]">
                <th className="px-4 py-2.5">Cycle</th>
                <th className="px-4 py-2.5">Period</th>
                <th className="px-4 py-2.5 text-right">Due</th>
                <th className="px-4 py-2.5 text-right">Paid</th>
                <th className="px-4 py-2.5 text-right">Balance</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {data.cycles.map((c) => {
                const paid = paidByCycle.get(c.id) ?? 0n;
                const bal = c.rentDueMinor > paid ? c.rentDueMinor - paid : 0n;
                return (
                  <tr key={c.id}>
                    <td className="px-4 py-2.5 tabular-nums font-medium">
                      #{c.cycleNumber}
                    </td>
                    <td className="px-4 py-2.5 tabular-nums text-xs text-[var(--ink-secondary)]">
                      {c.periodStart} to {c.periodEnd}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {formatMinorUnits(c.rentDueMinor, c.currency)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-[var(--status-active-fg)]">
                      {formatMinorUnits(paid, c.currency)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {formatMinorUnits(bal, c.currency)}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge
                        tone={
                          c.status === "PAID"
                            ? "active"
                            : c.status === "PARTIALLY_PAID"
                              ? "immediate"
                              : "neutral"
                        }
                      >
                        {c.status.replaceAll("_", " ")}
                      </Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Tenancy Ledger History */}
      <section className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
        <div className="border-b border-[var(--border-hairline)] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
            Ledger entries ({data.entries.length})
          </h2>
        </div>
        {data.entries.length === 0 ? (
          <p className="px-5 py-6 text-sm text-[var(--ink-secondary)]">
            No payments or fees recorded for this tenancy yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-xs font-medium text-[var(--ink-secondary)]">
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Type &amp; narration</th>
                  <th className="px-4 py-2.5">Bucket</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {data.entries.map((entry) => {
                  const isReversed = reversedEntryIds.has(entry.id);
                  const isReversal = entry.entryType === "VOID_REVERSAL";
                  return (
                    <tr
                      key={entry.id}
                      className={isReversed ? "opacity-55" : undefined}
                    >
                      <td className="px-4 py-2.5 tabular-nums text-xs text-[var(--ink-secondary)]">
                        {entry.transactionDate}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-medium text-[var(--ink-primary)]">
                            {entry.entryType.replaceAll("_", " ")}
                          </span>
                          {entry.receiptNumber ? (
                            <span className="tabular-nums text-[11px] text-[var(--accent-chambers)]">
                              {entry.receiptNumber}
                            </span>
                          ) : null}
                          {isReversed ? (
                            <Badge tone="overdue">Voided</Badge>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                          {entry.description}
                        </p>
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge tone="neutral">
                          {entry.fundBucket.replaceAll("_", " ")}
                        </Badge>
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right tabular-nums font-medium ${
                          entry.direction === "CREDIT"
                            ? "text-[var(--status-active-fg)]"
                            : "text-[var(--status-overdue-fg)]"
                        }`}
                      >
                        {entry.direction === "CREDIT" ? "+" : "-"}
                        {formatMinorUnits(entry.amountMinor, entry.currency)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          {entry.entryType === "RENT_PAYMENT" && !isReversed ? (
                            <>
                              <a
                                href={`/api/receipts/${entry.id}/pdf`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs font-medium text-[var(--accent-chambers)] hover:underline"
                              >
                                PDF
                              </a>
                              <WhatsAppShareButton
                                label="WhatsApp"
                                phone={tenant.whatsappPhone || tenant.phone}
                                text={buildReceiptWhatsAppText({
                                  chamberName: ctx.chamber.name,
                                  tenantName: tenant.fullName,
                                  receiptNumber: entry.receiptNumber || "",
                                  amountFormatted: formatMinorUnits(
                                    entry.amountMinor,
                                    entry.currency,
                                  ),
                                  propertyTitle: property.title,
                                  unitLabel: unit.unitLabel,
                                  periodStart: entry.periodCoveredStart,
                                  periodEnd: entry.periodCoveredEnd,
                                })}
                              />
                            </>
                          ) : null}
                          {canVoid && !isReversed && !isReversal ? (
                            <VoidEntryButton
                              transactionGroupId={entry.transactionGroupId}
                            />
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
