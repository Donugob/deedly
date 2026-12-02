import { describe, expect, it } from "vitest";
import {
  addDays,
  addMonthsClamped,
  computeCycleEnd,
  computeNextCycle,
  getDefaultStatutoryNoticeRule,
} from "@/lib/dates";
import { minorToWords } from "@/lib/money";
import { buildWhatsAppUrl, normalizeNigerianPhone } from "@/lib/whatsapp";

describe("calendar date math & Nigerian statutory defaults", () => {
  it("clamps month-end dates accurately across leap and non-leap years", () => {
    expect(addMonthsClamped("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonthsClamped("2024-01-31", 1)).toBe("2024-02-29");
    expect(addMonthsClamped("2026-01-01", 12)).toBe("2027-01-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("computes cycle end and next cycle boundaries across tenancy types", () => {
    expect(computeCycleEnd("2026-01-01", "YEARLY")).toBe("2026-12-31");
    expect(computeCycleEnd("2026-01-01", "HALF_YEARLY")).toBe("2026-06-30");
    expect(computeCycleEnd("2026-01-01", "QUARTERLY")).toBe("2026-03-31");
    expect(computeCycleEnd("2026-01-01", "MONTHLY")).toBe("2026-01-31");
    expect(computeCycleEnd("2026-01-01", "WEEKLY")).toBe("2026-01-07");
    expect(computeCycleEnd("2026-01-01", "FIXED_TERM", "2028-06-30")).toBe(
      "2028-06-30",
    );

    expect(computeNextCycle("2026-12-31", "YEARLY")).toEqual({
      periodStart: "2027-01-01",
      periodEnd: "2027-12-31",
    });
  });

  it("applies Lagos vs classic Nigerian Recovery of Premises defaults", () => {
    const lagosYearly = getDefaultStatutoryNoticeRule("YEARLY", "Lagos");
    expect(lagosYearly).toEqual({
      requiresNoticeToQuit: true,
      noticePeriodValue: 6,
      noticePeriodUnit: "MONTHS",
      anniversaryRuleApplies: false,
    });

    const abujaHalfYearly = getDefaultStatutoryNoticeRule("HALF_YEARLY", "FCT Abuja");
    expect(abujaHalfYearly).toEqual({
      requiresNoticeToQuit: true,
      noticePeriodValue: 6,
      noticePeriodUnit: "MONTHS",
      anniversaryRuleApplies: true,
    });

    const lagosHalfYearly = getDefaultStatutoryNoticeRule("HALF_YEARLY", "Lagos State");
    expect(lagosHalfYearly.noticePeriodValue).toBe(3);

    const fixedTerm = getDefaultStatutoryNoticeRule("FIXED_TERM", "Lagos");
    expect(fixedTerm.requiresNoticeToQuit).toBe(false);
    expect(fixedTerm.noticePeriodValue).toBeNull();
  });

  it("formats receipt amounts in words and normalizes Nigerian WhatsApp numbers", () => {
    expect(minorToWords(250_000_000n, "NGN")).toBe(
      "Two Million Five Hundred Thousand Naira Only",
    );
    expect(minorToWords(125_050n, "NGN")).toBe(
      "One Thousand Two Hundred Fifty Naira, Fifty Kobo Only",
    );
    expect(normalizeNigerianPhone("0803-555-0101")).toBe("2348035550101");
    expect(buildWhatsAppUrl("0803 555 0101", "Receipt RCP-2026-0001")).toContain(
      "https://wa.me/2348035550101?text=",
    );
  });
});
