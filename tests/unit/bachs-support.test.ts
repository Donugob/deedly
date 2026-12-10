import { describe, expect, it } from "vitest";
import {
  formatBachsDecimalAmount,
  formatSupportDisplayAmount,
  isTrustedBachsCheckoutUrl,
  resolveBachsBaseUrl,
  validateSupportAmount,
} from "@/lib/bachs";

describe("Bachs voluntary support helpers", () => {
  it("resolves sandbox vs live Bachs API base URLs from key prefix", () => {
    expect(resolveBachsBaseUrl("sk_sandbox_abc123")).toBe(
      "https://sandbox-api.bachs.io",
    );
    expect(resolveBachsBaseUrl("sk_live_xyz987")).toBe("https://api.bachs.io");
  });

  it("formats amounts as decimal strings (standard currency precision, not minor units)", () => {
    expect(formatBachsDecimalAmount(5000)).toBe("5000.00");
    expect(formatBachsDecimalAmount(15.5)).toBe("15.50");
    expect(formatSupportDisplayAmount(15000, "NGN")).toBe("₦15,000");
    expect(formatSupportDisplayAmount(25, "USD")).toBe("$25");
  });

  it("validates NGN and USD minimum and maximum bounds", () => {
    expect(validateSupportAmount("NGN", 5000)).toEqual({
      ok: true,
      formatted: "5000.00",
    });
    expect(validateSupportAmount("NGN", 500).ok).toBe(false);
    expect(validateSupportAmount("NGN", 9_000_000).ok).toBe(false);
    expect(validateSupportAmount("NGN", Number.NaN).ok).toBe(false);

    expect(validateSupportAmount("USD", 15)).toEqual({
      ok: true,
      formatted: "15.00",
    });
    expect(validateSupportAmount("USD", 1).ok).toBe(false);
    expect(validateSupportAmount("USD", -10).ok).toBe(false);
    expect(validateSupportAmount("USD", 10_000).ok).toBe(false);
  });

  it("only trusts HTTPS checkout URLs hosted on bachs.io", () => {
    expect(
      isTrustedBachsCheckoutUrl("https://checkout.bachs.io/c/abc123"),
    ).toBe(true);
    expect(
      isTrustedBachsCheckoutUrl("https://sandbox-checkout.bachs.io/c/xyz"),
    ).toBe(true);
    expect(isTrustedBachsCheckoutUrl("http://checkout.bachs.io/c/abc")).toBe(
      false,
    );
    expect(isTrustedBachsCheckoutUrl("https://evil-bachs.io/c/abc")).toBe(
      false,
    );
    expect(isTrustedBachsCheckoutUrl("javascript:alert(1)")).toBe(false);
  });
});
