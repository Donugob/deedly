import { describe, expect, it } from "vitest";
import {
  calculateFeeMinor,
  formatBpsAsPercent,
  formatMinorUnits,
  parseMajorToMinor,
  serializeMinor,
} from "@/lib/money";

describe("money utilities (BigInt minor-unit fiduciary math)", () => {
  it("computes exact commission fees with half-up rounding", () => {
    // 10% of ₦2,500,000.00 = ₦250,000.00
    expect(calculateFeeMinor(250_000_000n, 1000)).toBe(25_000_000n);
    // 12.5% of ₦1,000,000.00 = ₦125,000.00
    expect(calculateFeeMinor(100_000_000n, 1250)).toBe(12_500_000n);
    // Half-up rounding boundary: 15 * 1000 / 10000 = 1.5 -> rounds up to 2
    expect(calculateFeeMinor(15n, 1000)).toBe(2n);
    // Below half: 14 * 1000 / 10000 = 1.4 -> rounds down to 1
    expect(calculateFeeMinor(14n, 1000)).toBe(1n);
    // Zero and 100%
    expect(calculateFeeMinor(500_000n, 0)).toBe(0n);
    expect(calculateFeeMinor(500_000n, 10000)).toBe(500_000n);
  });

  it("rejects invalid fee inputs", () => {
    expect(() => calculateFeeMinor(-1n, 1000)).toThrow(RangeError);
    expect(() => calculateFeeMinor(100n, -1)).toThrow(RangeError);
    expect(() => calculateFeeMinor(100n, 10001)).toThrow(RangeError);
    expect(() => calculateFeeMinor(100n, 10.5)).toThrow(RangeError);
  });

  it("parses major-unit strings to exact minor units without float drift", () => {
    expect(parseMajorToMinor("2,500,000")).toBe(250_000_000n);
    expect(parseMajorToMinor("₦2,500,000.50")).toBe(250_000_050n);
    expect(parseMajorToMinor("19.9")).toBe(1990n);
    expect(parseMajorToMinor("-150.25")).toBe(-15025n);
    expect(() => parseMajorToMinor("10.123")).toThrow();
    expect(() => parseMajorToMinor("abc")).toThrow();
  });

  it("formats minor units cleanly for tabular display", () => {
    expect(formatMinorUnits(250_000_000n, "NGN")).toBe("₦2,500,000.00");
    expect(formatMinorUnits("-15025", "USD")).toBe("-$150.25");
    expect(formatMinorUnits(0n, "GBP")).toBe("£0.00");
    expect(serializeMinor(900_000_000_000n)).toBe("900000000000");
    expect(formatBpsAsPercent(1000)).toBe("10%");
    expect(formatBpsAsPercent(1250)).toBe("12.50%");
  });
});
