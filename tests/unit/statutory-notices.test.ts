import { describe, expect, it } from "vitest";
import {
  calculateNoticeToQuitWindow,
  calculateSevenDayIntention,
  computeLatestServiceDateForExpiry,
} from "@/lib/statutory-notices";

describe("Nigerian statutory notice calculator", () => {
  it("computes exact 6 clear months cutoff for Abuja yearly tenancy expiring Dec 31", () => {
    const calc = calculateNoticeToQuitWindow({
      tenancyType: "YEARLY",
      jurisdictionState: "FCT - Abuja",
      currentCycleStart: "2026-01-01",
      currentCycleEnd: "2026-12-31",
      requiresNoticeToQuit: true,
      noticePeriodValue: 6,
      noticePeriodUnit: "MONTHS",
      anniversaryRuleApplies: true,
      asOfDate: "2026-06-01",
    });

    expect(calc.requiresNoticeToQuit).toBe(true);
    // 6 clear months ending Dec 31 starts July 1 -> latest service date is June 30
    expect(calc.latestServiceDate).toBe("2026-06-30");
    expect(calc.recommendedExpiryDate).toBe("2026-12-31");
    expect(calc.missedCurrentCycleWindow).toBe(false);
    expect(calc.daysUntilCutoff).toBe(29);
    expect(calc.earliestSevenDayNoticeDate).toBe("2027-01-01");
  });

  it("rolls over to next anniversary eve when cutoff is missed under classic rule", () => {
    const calc = calculateNoticeToQuitWindow({
      tenancyType: "YEARLY",
      jurisdictionState: "Rivers",
      currentCycleStart: "2026-01-01",
      currentCycleEnd: "2026-12-31",
      requiresNoticeToQuit: true,
      noticePeriodValue: 6,
      noticePeriodUnit: "MONTHS",
      anniversaryRuleApplies: true,
      asOfDate: "2026-07-15",
    });

    expect(calc.missedCurrentCycleWindow).toBe(true);
    expect(calc.nextAnniversaryExpiryDate).toBe("2027-12-31");
    expect(calc.nextAnniversaryLatestServiceDate).toBe("2027-06-30");
    expect(calc.recommendedExpiryDate).toBe("2027-12-31");
  });

  it("computes rolling clear-month expiry under Lagos State Tenancy Law 2011 when anniversary eve is missed", () => {
    const calc = calculateNoticeToQuitWindow({
      tenancyType: "YEARLY",
      jurisdictionState: "Lagos",
      currentCycleStart: "2026-01-01",
      currentCycleEnd: "2026-12-31",
      requiresNoticeToQuit: true,
      noticePeriodValue: 6,
      noticePeriodUnit: "MONTHS",
      anniversaryRuleApplies: false,
      asOfDate: "2026-08-31",
    });

    expect(calc.missedCurrentCycleWindow).toBe(true);
    // Aug 31 + 6 months clamped in non-leap year 2027 -> Feb 28
    expect(calc.recommendedExpiryDate).toBe("2027-02-28");
    expect(calc.earliestSevenDayNoticeDate).toBe("2027-03-01");
  });

  it("handles leap year February clamping accurately", () => {
    // Expiry 2028-02-29 (leap year): day after is 2028-03-01, minus 6 months = 2027-09-01, minus 1 day = 2027-08-31
    expect(computeLatestServiceDateForExpiry("2028-02-29", 6, "MONTHS")).toBe(
      "2027-08-31",
    );
  });

  it("skips Stage 1 Notice to Quit for FIXED_TERM tenancies", () => {
    const calc = calculateNoticeToQuitWindow({
      tenancyType: "FIXED_TERM",
      jurisdictionState: "Lagos",
      currentCycleStart: "2026-01-01",
      currentCycleEnd: "2027-12-31",
      requiresNoticeToQuit: false,
      noticePeriodValue: null,
      noticePeriodUnit: null,
      anniversaryRuleApplies: false,
      asOfDate: "2027-10-01",
    });

    expect(calc.requiresNoticeToQuit).toBe(false);
    expect(calc.latestServiceDate).toBeNull();
    expect(calc.earliestSevenDayNoticeDate).toBe("2028-01-01");
  });

  it("computes Stage 2 Seven-Day Intention clear-day expiry and court filing date", () => {
    const stage2 = calculateSevenDayIntention("2026-12-31", "2027-01-02");
    expect(stage2.earliestServiceDate).toBe("2027-01-01");
    expect(stage2.recommendedExpiryDate).toBe("2027-01-09");
    expect(stage2.earliestCourtFilingDate).toBe("2027-01-10");
  });
});
