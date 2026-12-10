export const TENANCY_TYPES = [
  "WEEKLY",
  "MONTHLY",
  "QUARTERLY",
  "HALF_YEARLY",
  "YEARLY",
  "FIXED_TERM",
] as const;

export type TenancyType = (typeof TENANCY_TYPES)[number];

export type NoticePeriodUnit = "DAYS" | "WEEKS" | "MONTHS";

function parseIsoDate(isoDate: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) {
    throw new Error(`Invalid ISO date (expected YYYY-MM-DD): "${isoDate}"`);
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

function formatUtcDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function daysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

export function addDays(isoDate: string, days: number): string {
  const { year, month, day } = parseIsoDate(isoDate);
  const dt = new Date(Date.UTC(year, month - 1, day + days));
  return formatUtcDate(dt);
}

/**
 * Adds calendar months while clamping end-of-month dates cleanly
 * (e.g., 2026-01-31 + 1 month = 2026-02-28; 2024-01-31 + 1 month = 2024-02-29).
 */
export function addMonthsClamped(isoDate: string, months: number): string {
  const { year, month, day } = parseIsoDate(isoDate);
  const totalMonths = year * 12 + (month - 1) + months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12 + 1;
  const maxDay = daysInMonth(targetYear, targetMonth);
  const clampedDay = Math.min(day, maxDay);
  return `${targetYear}-${String(targetMonth).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
}

export function computeCycleEnd(
  cycleStart: string,
  tenancyType: TenancyType,
  customEnd?: string,
): string {
  if (tenancyType === "FIXED_TERM") {
    if (!customEnd) {
      return addDays(addMonthsClamped(cycleStart, 12), -1);
    }
    parseIsoDate(customEnd);
    return customEnd;
  }

  switch (tenancyType) {
    case "WEEKLY":
      return addDays(cycleStart, 6);
    case "MONTHLY":
      return addDays(addMonthsClamped(cycleStart, 1), -1);
    case "QUARTERLY":
      return addDays(addMonthsClamped(cycleStart, 3), -1);
    case "HALF_YEARLY":
      return addDays(addMonthsClamped(cycleStart, 6), -1);
    case "YEARLY":
      return addDays(addMonthsClamped(cycleStart, 12), -1);
  }
}

export function computeNextCycle(
  prevEnd: string,
  tenancyType: TenancyType,
): { periodStart: string; periodEnd: string } {
  const periodStart = addDays(prevEnd, 1);
  const periodEnd = computeCycleEnd(periodStart, tenancyType);
  return { periodStart, periodEnd };
}

export interface StatutoryNoticeDefault {
  requiresNoticeToQuit: boolean;
  noticePeriodValue: number | null;
  noticePeriodUnit: NoticePeriodUnit | null;
  anniversaryRuleApplies: boolean;
}

/**
 * Default statutory notice period rules under Nigerian tenancy law
 * (Lagos State Tenancy Law 2011 vs. classic Recovery of Premises Laws).
 * Always subject to express contractual override in the tenancy agreement.
 */
export function getDefaultStatutoryNoticeRule(
  tenancyType: TenancyType,
  jurisdictionState: string,
): StatutoryNoticeDefault {
  const isLagos = jurisdictionState.trim().toLowerCase().includes("lagos");

  switch (tenancyType) {
    case "WEEKLY":
      return {
        requiresNoticeToQuit: true,
        noticePeriodValue: 7,
        noticePeriodUnit: "DAYS",
        anniversaryRuleApplies: false,
      };
    case "MONTHLY":
      return {
        requiresNoticeToQuit: true,
        noticePeriodValue: 1,
        noticePeriodUnit: "MONTHS",
        anniversaryRuleApplies: !isLagos,
      };
    case "QUARTERLY":
      return {
        requiresNoticeToQuit: true,
        noticePeriodValue: 3,
        noticePeriodUnit: "MONTHS",
        anniversaryRuleApplies: !isLagos,
      };
    case "HALF_YEARLY":
      return {
        requiresNoticeToQuit: true,
        noticePeriodValue: isLagos ? 3 : 6,
        noticePeriodUnit: "MONTHS",
        anniversaryRuleApplies: !isLagos,
      };
    case "YEARLY":
      return {
        requiresNoticeToQuit: true,
        noticePeriodValue: 6,
        noticePeriodUnit: "MONTHS",
        anniversaryRuleApplies: !isLagos,
      };
    case "FIXED_TERM":
      return {
        requiresNoticeToQuit: false,
        noticePeriodValue: null,
        noticePeriodUnit: null,
        anniversaryRuleApplies: false,
      };
  }
}

export function todayIsoUtc(): string {
  return formatUtcDate(new Date());
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

const SHORT_DATE_FMT = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const LONG_DATE_FMT = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const LAGOS_DATETIME_FMT = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: "Africa/Lagos",
});

/**
 * Formats an ISO YYYY-MM-DD date string into human-readable Nigerian/UK format
 * (e.g., "2026-12-05" -> "5 Dec 2026") in strict UTC so dates never shift.
 */
export function formatDisplayDate(
  isoDate: string | null | undefined,
): string {
  if (!isoDate) return "—";
  const trimmed = isoDate.trim();
  const match = ISO_DATE_RE.exec(trimmed);
  if (!match) return trimmed;
  const dt = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])),
  );
  return SHORT_DATE_FMT.format(dt);
}

/**
 * Formats an ISO YYYY-MM-DD date string into formal long format for legal PDFs
 * (e.g., "2026-12-05" -> "5 December 2026").
 */
export function formatLongDate(isoDate: string | null | undefined): string {
  if (!isoDate) return "—";
  const trimmed = isoDate.trim();
  const match = ISO_DATE_RE.exec(trimmed);
  if (!match) return trimmed;
  const dt = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])),
  );
  return LONG_DATE_FMT.format(dt);
}

/**
 * Formats a date range cleanly (e.g., "5 Dec 2026 – 4 Dec 2027").
 */
export function formatDateRange(
  start?: string | null,
  end?: string | null,
): string {
  if (!start && !end) return "—";
  if (start && end) {
    return `${formatDisplayDate(start)} – ${formatDisplayDate(end)}`;
  }
  return formatDisplayDate(start || end);
}

/**
 * Formats a timestamp in West Africa Time (Africa/Lagos) for activity logs.
 */
export function formatDisplayDateTime(date: Date | string): string {
  const dt = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(dt.getTime())) return "—";
  return `${LAGOS_DATETIME_FMT.format(dt)} WAT`;
}
