import { ArrowLeft, FilePdf } from "@phosphor-icons/react/dist/ssr";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  EmailReceiptButton,
  EmailRentReminderButton,
} from "@/components/domain/email-action-buttons";
import { WhatsAppShareButton } from "@/components/domain/whatsapp-share-button";
import { Badge } from "@/components/ui/badge";
import { PageReveal } from "@/components/ui/motion";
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
  users,
} from "@/db/schema";
import {
  addDays,
  computeCycleEnd,
  formatDateRange,
  formatDisplayDate,
  todayIsoUtc,
  type NoticePeriodUnit,
  type TenancyType,
} from "@/lib/dates";
import {
  formatCycleStatus,
  formatEntryType,
  formatFundBucket,
  formatTenancyStatus,
  formatTenancyType,
} from "@/lib/labels";
import { formatMinorUnits } from "@/lib/money";
import { maskIdNumber } from "@/lib/pii";
import { canAccessNotices, hasPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { calculateNoticeToQuitWindow } from "@/lib/statutory-notices";
import { buildReceiptWhatsAppText } from "@/lib/whatsapp";
import { LogPaymentForm } from "@/modules/ledger/log-payment-form";
import { LogServiceChargeSheet } from "@/modules/ledger/log-service-charge-sheet";
import { SettleCautionSheet } from "@/modules/ledger/settle-caution-sheet";
import { VoidEntryButton } from "@/modules/ledger/void-entry-button";
import { NoticePanel } from "@/modules/notices/notice-panel";
import { RenewCycleCard } from "@/modules/tenancies/renew-cycle-card";
import { TenancyManagementPanel } from "@/modules/tenancies/tenancy-management-panel";
import {
  TenancyTabs,
  type TenancyTabKey,
} from "@/modules/tenancies/tenancy-tabs";

export default async function TenancyDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ tenancyId: string }>;
  searchParams: Promise<{ tab?: string; action?: string; review?: string }>;
}) {
  const { tenancyId } = await params;
  const { tab, action, review } = await searchParams;
  const ctx = await requireChamberContext();
  const canLogPayment = hasPermission(ctx.role, "payment:log", ctx.chamber.rolePermissions);
  const canVoid = hasPermission(ctx.role, "ledger:void", ctx.chamber.rolePermissions);
  const canWriteTenancy = hasPermission(ctx.role, "tenancy:write", ctx.chamber.rolePermissions);
  const canDraftNotice = hasPermission(ctx.role, "notice:draft", ctx.chamber.rolePermissions);
  const canVerifyNotice = hasPermission(ctx.role, "notice:verify", ctx.chamber.rolePermissions);
  const canServeNotice = hasPermission(ctx.role, "notice:serve", ctx.chamber.rolePermissions);
  const canReadNotices = canAccessNotices(ctx.permissions);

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

    const userIds = Array.from(
      new Set(
        notices
          .flatMap((n) => [n.draftedBy, n.counselVerifiedBy])
          .filter((id): id is string => Boolean(id)),
      ),
    );
    const noticeUsers =
      userIds.length > 0
        ? await tx
            .select({ id: users.id, fullName: users.fullName })
            .from(users)
            .where(inArray(users.id, userIds))
        : [];
    const userNameById = new Map(noticeUsers.map((u) => [u.id, u.fullName]));

    return { row, cycles, entries, notices, userNameById };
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

  // Sum non-voided rent paid per cycle + live held caution deposit
  const paidByCycle = new Map<string, bigint>();
  let heldCautionDepositMinor = 0n;
  for (const e of data.entries) {
    if (e.entryType === "VOID_REVERSAL" || reversedEntryIds.has(e.id)) {
      continue;
    }
    if (e.entryType === "RENT_PAYMENT" && e.rentCycleId) {
      paidByCycle.set(
        e.rentCycleId,
        (paidByCycle.get(e.rentCycleId) ?? 0n) + e.amountMinor,
      );
    }
    if (e.fundBucket === "CAUTION_DEPOSIT") {
      heldCautionDepositMinor +=
        e.direction === "CREDIT" ? e.amountMinor : -e.amountMinor;
    }
  }
  if (heldCautionDepositMinor < 0n) {
    heldCautionDepositMinor = 0n;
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
    issuedDate: n.issuedDate,
    servedDate: n.servedDate,
    expiresDate: n.expiresDate,
    serviceMethod: n.serviceMethod,
    servedByName: n.servedByName,
    draftedByName: n.draftedBy
      ? (data.userNameById.get(n.draftedBy) ?? null)
      : null,
    verifiedByCounselId: n.counselVerifiedBy,
    verifiedByCounselAt: n.counselVerifiedAt?.toISOString() ?? null,
    verifiedByName: n.counselVerifiedBy
      ? (data.userNameById.get(n.counselVerifiedBy) ?? null)
      : null,
    customBody: n.customBody,
    waivedReason: n.waivedReason,
    notes: n.notes,
    createdAt: n.createdAt.toISOString(),
  }));

  const activeNoticeCount = serializedNotices.filter(
    (n) => n.status === "DRAFT" || n.status === "SERVED",
  ).length;

  const initialTab: TenancyTabKey =
    (tab === "notices" || action === "draft" || Boolean(review)) &&
    canReadNotices
      ? "notices"
      : tab === "details"
        ? "details"
        : "rent";

  const agreedRentFormatted = formatMinorUnits(
    tenancy.agreedRentMinor,
    tenancy.currency,
  );

  const latestCycle = data.cycles[data.cycles.length - 1];
  const suggestedNextStart = latestCycle
    ? addDays(latestCycle.periodEnd, 1)
    : tenancy.currentCycleStart;
  const suggestedNextEnd = computeCycleEnd(
    suggestedNextStart,
    tenancy.tenancyType as TenancyType,
  );

  const rentContent = (
    <>
      {canLogPayment && openCycle && tenancy.status !== "TERMINATED" ? (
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
            forceOpenForm={action === "log"}
          />
        </section>
      ) : !openCycle &&
        tenancy.status !== "TERMINATED" &&
        (canWriteTenancy || canLogPayment) ? (
        <RenewCycleCard
          tenancyId={tenancy.id}
          tenantName={tenant.fullName}
          tenancyType={tenancy.tenancyType}
          currency={tenancy.currency}
          defaultRentMajor={(Number(tenancy.agreedRentMinor) / 100).toString()}
          lastPaidCycleNumber={lastPaidCycle?.cycleNumber ?? null}
          lastPaidThroughDate={lastPaidCycle?.periodEnd ?? null}
          suggestedNextStart={suggestedNextStart}
          suggestedNextEnd={suggestedNextEnd}
        />
      ) : null}

      {/* Rent Cycles & Arrears */}
      <section className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] shadow-[var(--shadow-card)]">
        <div className="border-b border-[var(--border-hairline)] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
            Rent cycles &amp; balance
          </h2>
        </div>

        {/* Mobile Cards */}
        <div className="divide-y divide-[var(--border-hairline)] md:hidden">
          {data.cycles.map((c) => {
            const paid = paidByCycle.get(c.id) ?? 0n;
            const bal = c.rentDueMinor > paid ? c.rentDueMinor - paid : 0n;
            return (
              <div key={c.id} className="space-y-2 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[var(--ink-primary)]">
                      Cycle #{c.cycleNumber}
                    </p>
                    <p className="text-xs tabular-nums text-[var(--ink-secondary)]">
                      {formatDateRange(c.periodStart, c.periodEnd)}
                    </p>
                  </div>
                  <Badge
                    tone={
                      c.status === "PAID"
                        ? "active"
                        : c.status === "PARTIALLY_PAID"
                          ? "immediate"
                          : "neutral"
                    }
                  >
                    {formatCycleStatus(c.status)}
                  </Badge>
                </div>
                <div className="flex items-center justify-between border-t border-[var(--border-hairline)] pt-2 text-xs tabular-nums">
                  <span className="text-[var(--ink-secondary)]">
                    Paid{" "}
                    <strong className="text-[var(--status-active-fg)]">
                      {formatMinorUnits(paid, c.currency)}
                    </strong>{" "}
                    of {formatMinorUnits(c.rentDueMinor, c.currency)}
                  </span>
                  <span className="font-semibold text-[var(--ink-primary)]">
                    Bal: {formatMinorUnits(bal, c.currency)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto md:block">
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
                      {formatDateRange(c.periodStart, c.periodEnd)}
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
                        {formatCycleStatus(c.status)}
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
      <section className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
              Payments &amp; receipts ({data.entries.length})
            </h2>
            {heldCautionDepositMinor > 0n ? (
              <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                Caution deposit held:{" "}
                <strong className="tabular-nums text-[var(--ink-primary)]">
                  {formatMinorUnits(heldCautionDepositMinor, tenancy.currency)}
                </strong>
              </p>
            ) : null}
          </div>
          {canLogPayment ? (
            <div className="flex flex-wrap items-center gap-2">
              <LogServiceChargeSheet
                tenancyId={tenancy.id}
                tenantName={tenant.fullName}
                currency={tenancy.currency}
              />
              {heldCautionDepositMinor > 0n ? (
                <SettleCautionSheet
                  tenancyId={tenancy.id}
                  tenantName={tenant.fullName}
                  currency={tenancy.currency}
                  heldMinorStr={heldCautionDepositMinor.toString()}
                />
              ) : null}
            </div>
          ) : null}
        </div>
        {data.entries.length === 0 ? (
          <p className="px-5 py-6 text-sm text-[var(--ink-secondary)]">
            No payments or fees recorded for this tenancy yet.
          </p>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="divide-y divide-[var(--border-hairline)] md:hidden">
              {data.entries.map((entry) => {
                const isReversed = reversedEntryIds.has(entry.id);
                const isReversal = entry.entryType === "VOID_REVERSAL";
                return (
                  <div
                    key={entry.id}
                    className={`space-y-2 p-4 ${isReversed ? "opacity-55" : ""}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold text-[var(--ink-primary)]">
                            {formatEntryType(entry.entryType)}
                          </span>
                          {entry.receiptNumber ? (
                            <span className="font-mono text-xs text-[var(--accent-chambers)]">
                              {entry.receiptNumber}
                            </span>
                          ) : null}
                          {isReversed ? (
                            <Badge tone="overdue">Cancelled</Badge>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                          {entry.description}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 text-sm font-semibold tabular-nums ${
                          entry.direction === "CREDIT"
                            ? "text-[var(--status-active-fg)]"
                            : "text-[var(--status-overdue-fg)]"
                        }`}
                      >
                        {entry.direction === "CREDIT" ? "+" : "-"}
                        {formatMinorUnits(entry.amountMinor, entry.currency)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2 text-xs">
                      <span className="tabular-nums text-[var(--ink-muted)]">
                        {formatDisplayDate(entry.transactionDate)} ·{" "}
                        {formatFundBucket(entry.fundBucket)}
                      </span>
                      <div className="flex items-center gap-2.5">
                        {(entry.entryType === "RENT_PAYMENT" ||
                          entry.entryType === "SERVICE_CHARGE_PAYMENT") &&
                        !isReversed ? (
                          <>
                            <a
                              href={`/api/receipts/${entry.id}/pdf`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-semibold text-[var(--accent-chambers)]"
                            >
                              <FilePdf size={14} weight="regular" />
                              PDF
                            </a>
                            {canLogPayment ? (
                              <EmailReceiptButton
                                entryId={entry.id}
                                receiptNumber={entry.receiptNumber}
                                defaultEmail={tenant.email}
                              />
                            ) : null}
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
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-xs font-medium text-[var(--ink-secondary)]">
                    <th className="px-4 py-2.5">Date</th>
                    <th className="px-4 py-2.5">Type &amp; narration</th>
                    <th className="px-4 py-2.5">Account</th>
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
                          {formatDisplayDate(entry.transactionDate)}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-[var(--ink-primary)]">
                              {formatEntryType(entry.entryType)}
                            </span>
                            {entry.receiptNumber ? (
                              <span className="font-mono text-xs text-[var(--accent-chambers)]">
                                {entry.receiptNumber}
                              </span>
                            ) : null}
                            {isReversed ? (
                              <Badge tone="overdue">Cancelled</Badge>
                            ) : null}
                          </div>
                          <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                            {entry.description}
                          </p>
                        </td>
                        <td className="px-4 py-2.5">
                          <Badge tone="neutral">
                            {formatFundBucket(entry.fundBucket)}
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
                            {(entry.entryType === "RENT_PAYMENT" ||
                              entry.entryType === "SERVICE_CHARGE_PAYMENT") &&
                            !isReversed ? (
                              <>
                                <a
                                  href={`/api/receipts/${entry.id}/pdf`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-xs font-semibold text-[var(--accent-chambers)] hover:underline"
                                >
                                  PDF
                                </a>
                                {canLogPayment ? (
                                  <EmailReceiptButton
                                    entryId={entry.id}
                                    receiptNumber={entry.receiptNumber}
                                    defaultEmail={tenant.email}
                                  />
                                ) : null}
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
          </>
        )}
      </section>
    </>
  );

  const noticesContent = (
    <NoticePanel
      tenancyId={tenancy.id}
      calculation={noticeCalc}
      notices={serializedNotices}
      canDraft={canDraftNotice}
      canVerify={canVerifyNotice}
      canServe={canServeNotice}
      todayIso={todayIso}
      defaultServerName={ctx.user.name}
      defaultOpenDraft={action === "draft"}
      defaultReviewNoticeId={review ?? null}
      noticeContext={{
        chamberName: ctx.chamber.name,
        landlordName: client.fullName,
        tenantName: tenant.fullName,
        propertyTitle: property.title,
        propertyAddress: `${property.addressLine}, ${property.city}, ${property.state}`,
        unitLabel: unit.unitLabel,
        tenancyType: tenancy.tenancyType,
        jurisdictionState: tenancy.jurisdictionState,
        agreedRentFormatted,
      }}
      whatsappContext={{
        chamberName: ctx.chamber.name,
        tenantName: tenant.fullName,
        tenantPhone: tenant.whatsappPhone || tenant.phone,
        propertyTitle: property.title,
        unitLabel: unit.unitLabel,
        agreedRentFormatted,
      }}
    />
  );

  const detailsContent = (
    <TenancyManagementPanel
      tenancyId={tenancy.id}
      currency={tenancy.currency}
      status={tenancy.status}
      canWrite={canWriteTenancy}
      unitLabel={unit.unitLabel}
      propertyTitle={property.title}
      heldCautionDepositMinorStr={heldCautionDepositMinor.toString()}
      initial={{
        tenantFullName: tenant.fullName,
        tenantPhone: tenant.phone,
        tenantWhatsapp: tenant.whatsappPhone,
        tenantEmail: tenant.email,
        occupationOrBusiness: tenant.occupationOrBusiness,
        guarantorName: tenant.guarantorName,
        guarantorPhone: tenant.guarantorPhone,
        idType: tenant.idType,
        idNumber: tenant.idNumber,
        agreedRentMajor: (Number(tenancy.agreedRentMinor) / 100).toString(),
        nextRentReviewDate: tenancy.nextRentReviewDate,
      }}
    />
  );

  return (
    <PageReveal className="space-y-6">
      <div className="border-b border-[var(--border-hairline)] pb-4">
        <Link
          href="/tenancies"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
        >
          <ArrowLeft size={13} weight="regular" />
          Tenants
        </Link>
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)] sm:text-[26px]">
              {tenant.fullName}
            </h1>
            <Badge
              tone={tenancy.status === "TERMINATED" ? "neutral" : "active"}
              dot
            >
              {formatTenancyStatus(tenancy.status)}
            </Badge>
            <Badge tone="neutral">
              {formatTenancyType(tenancy.tenancyType)}
            </Badge>
          </div>
          {tenancy.status !== "TERMINATED" &&
          (canWriteTenancy || canDraftNotice || canLogPayment) ? (
            <EmailRentReminderButton
              tenancyId={tenancy.id}
              tenantName={tenant.fullName}
              defaultEmail={tenant.email}
            />
          ) : null}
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
      <section className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--border-hairline)] shadow-[var(--shadow-card)] lg:grid-cols-4">
        <div className="bg-[var(--surface-ledger)] p-4">
          <p className="text-xs text-[var(--ink-secondary)]">Agreed rent</p>
          <p className="mt-1 text-base font-semibold tabular-nums text-[var(--ink-primary)]">
            {agreedRentFormatted}
          </p>
        </div>
        <div className="bg-[var(--surface-ledger)] p-4">
          <p className="text-xs text-[var(--ink-secondary)]">Current period</p>
          <p className="mt-1 text-sm font-semibold tabular-nums text-[var(--ink-primary)]">
            {formatDateRange(
              tenancy.currentCycleStart,
              tenancy.currentCycleEnd,
            )}
          </p>
        </div>
        <div className="bg-[var(--surface-ledger)] p-4">
          <p className="text-xs text-[var(--ink-secondary)]">
            Statutory notice rule
          </p>
          <p className="mt-1 text-sm font-medium text-[var(--ink-primary)]">
            {tenancy.requiresNoticeToQuit
              ? `${tenancy.noticePeriodValue} ${tenancy.noticePeriodUnit?.toLowerCase()} (${tenancy.jurisdictionState})`
              : "Fixed-term (7-Day Intention only)"}
          </p>
        </div>
        <div className="bg-[var(--surface-ledger)] p-4">
          <p className="text-xs text-[var(--ink-secondary)]">
            Tenant contact &amp; ID
          </p>
          <p className="mt-1 text-xs tabular-nums text-[var(--ink-primary)]">
            {tenant.phone}
          </p>
          <p className="text-xs text-[var(--ink-muted)]">
            {tenant.idType
              ? `${tenant.idType}: ${maskIdNumber(tenant.idNumber)}`
              : "ID not recorded"}
          </p>
        </div>
      </section>

      {/* Focused 3-Tab Workspace */}
      <TenancyTabs
        initialTab={initialTab}
        noticeCount={activeNoticeCount}
        showNotices={canReadNotices}
        rentContent={rentContent}
        noticesContent={noticesContent}
        detailsContent={detailsContent}
      />
    </PageReveal>
  );
}
