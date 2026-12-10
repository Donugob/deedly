import {
  addDays,
  addMonthsClamped,
  computeNextCycle,
  todayIsoUtc,
  type NoticePeriodUnit,
  type TenancyType,
} from "./dates";

export interface NoticeWindowInput {
  tenancyType: TenancyType;
  jurisdictionState: string;
  currentCycleStart: string;
  currentCycleEnd: string;
  requiresNoticeToQuit: boolean;
  noticePeriodValue: number | null;
  noticePeriodUnit: NoticePeriodUnit | null;
  anniversaryRuleApplies: boolean;
  asOfDate?: string;
}

export interface NoticeWindowCalculation {
  requiresNoticeToQuit: boolean;
  latestServiceDate: string | null;
  recommendedExpiryDate: string | null;
  missedCurrentCycleWindow: boolean;
  nextAnniversaryLatestServiceDate: string | null;
  nextAnniversaryExpiryDate: string | null;
  earliestSevenDayNoticeDate: string;
  daysUntilCutoff: number | null;
  ruleSummary: string;
}

function diffDays(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

/**
 * Computes the latest date a Notice to Quit must be served to give
 * full clear calendar units ending on `targetExpiryDate`.
 */
export function computeLatestServiceDateForExpiry(
  targetExpiryDate: string,
  value: number,
  unit: NoticePeriodUnit,
): string {
  const dayAfterExpiry = addDays(targetExpiryDate, 1);
  let periodStart: string;
  switch (unit) {
    case "MONTHS":
      periodStart = addMonthsClamped(dayAfterExpiry, -value);
      break;
    case "WEEKS":
      periodStart = addDays(dayAfterExpiry, -(value * 7));
      break;
    case "DAYS":
      periodStart = addDays(dayAfterExpiry, -value);
      break;
  }
  return addDays(periodStart, -1);
}

/**
 * Computes the earliest valid expiry date when a Notice to Quit is served
 * on `servedDate` under jurisdictions where the anniversary rule does not apply
 * (e.g., Lagos State Tenancy Law 2011 periodic tenancies).
 */
export function computeNoticeExpiryFromService(
  servedDate: string,
  value: number,
  unit: NoticePeriodUnit,
): string {
  switch (unit) {
    case "MONTHS":
      return addMonthsClamped(servedDate, value);
    case "WEEKS":
      return addDays(servedDate, value * 7);
    case "DAYS":
      return addDays(servedDate, value);
  }
}

export function calculateNoticeToQuitWindow(
  input: NoticeWindowInput,
): NoticeWindowCalculation {
  const asOf = input.asOfDate ?? todayIsoUtc();

  if (!input.requiresNoticeToQuit || input.tenancyType === "FIXED_TERM") {
    return {
      requiresNoticeToQuit: false,
      latestServiceDate: null,
      recommendedExpiryDate: null,
      missedCurrentCycleWindow: false,
      nextAnniversaryLatestServiceDate: null,
      nextAnniversaryExpiryDate: null,
      earliestSevenDayNoticeDate: addDays(input.currentCycleEnd, 1),
      daysUntilCutoff: null,
      ruleSummary:
        "Fixed-term tenancy expires by effluxion of time. No Notice to Quit is required; serve the 7-Day Notice of Owner's Intention after expiration.",
    };
  }

  const value = input.noticePeriodValue ?? 6;
  const unit = input.noticePeriodUnit ?? "MONTHS";

  const latestServiceDate = computeLatestServiceDateForExpiry(
    input.currentCycleEnd,
    value,
    unit,
  );
  const daysUntilCutoff = diffDays(asOf, latestServiceDate);
  const missedCurrentCycleWindow = daysUntilCutoff < 0;

  let nextAnniversaryLatestServiceDate: string | null = null;
  let nextAnniversaryExpiryDate: string | null = null;
  let recommendedExpiryDate = input.currentCycleEnd;

  if (missedCurrentCycleWindow) {
    if (input.anniversaryRuleApplies) {
      const next = computeNextCycle(input.currentCycleEnd, input.tenancyType);
      nextAnniversaryExpiryDate = next.periodEnd;
      nextAnniversaryLatestServiceDate = computeLatestServiceDateForExpiry(
        next.periodEnd,
        value,
        unit,
      );
      recommendedExpiryDate = next.periodEnd;
    } else {
      // Lagos State Tenancy Law 2011: periodic notice need not terminate on anniversary eve
      recommendedExpiryDate = computeNoticeExpiryFromService(asOf, value, unit);
    }
  }

  const unitLabel = unit.toLowerCase();
  const ruleSummary = input.anniversaryRuleApplies
    ? `${input.jurisdictionState} (${input.tenancyType.replaceAll("_", " ")}): requires ${value} clear ${unitLabel} expiring on the eve of the tenancy anniversary (${recommendedExpiryDate}).`
    : `${input.jurisdictionState} (${input.tenancyType.replaceAll("_", " ")}): requires ${value} clear ${unitLabel}. Under Lagos State Tenancy Law 2011, notice need not expire on the anniversary eve (verify express lease clauses).`;

  return {
    requiresNoticeToQuit: true,
    latestServiceDate,
    recommendedExpiryDate,
    missedCurrentCycleWindow,
    nextAnniversaryLatestServiceDate,
    nextAnniversaryExpiryDate,
    earliestSevenDayNoticeDate: addDays(recommendedExpiryDate, 1),
    daysUntilCutoff,
    ruleSummary,
  };
}

export interface SevenDayCalculation {
  earliestServiceDate: string;
  recommendedExpiryDate: string;
  earliestCourtFilingDate: string;
}

/**
 * Computes Stage 2 Seven-Day Notice of Owner's Intention dates.
 * Must be served AFTER the Notice to Quit (or fixed-term lease) has expired
 * and must run for 7 clear days before instituting recovery proceedings.
 */
export function calculateSevenDayIntention(
  prerequisiteExpiryDate: string,
  servedDate?: string,
): SevenDayCalculation {
  const earliestServiceDate = addDays(prerequisiteExpiryDate, 1);
  const effectiveService =
    servedDate && servedDate >= earliestServiceDate
      ? servedDate
      : earliestServiceDate;
  const recommendedExpiryDate = addDays(effectiveService, 7);
  const earliestCourtFilingDate = addDays(recommendedExpiryDate, 1);

  return {
    earliestServiceDate,
    recommendedExpiryDate,
    earliestCourtFilingDate,
  };
}
