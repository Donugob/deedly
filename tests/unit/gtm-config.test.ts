import { describe, expect, it } from "vitest";
import { isGtmExcludedPath, resolveGtmId } from "@/lib/gtm";

describe("Optional Google Tag Manager helpers", () => {
  it("accepts valid GTM container IDs and rejects empty, doubled, or malformed values", () => {
    expect(resolveGtmId("GTM-P3BCT95J")).toBe("GTM-P3BCT95J");
    expect(resolveGtmId("  GTM-P3BCT95J  ")).toBe("GTM-P3BCT95J");

    expect(resolveGtmId(undefined)).toBeNull();
    expect(resolveGtmId("")).toBeNull();
    expect(resolveGtmId("   ")).toBeNull();
    expect(resolveGtmId("GTM-P3BCT95JGTM-P3BCT95J")).toBeNull();
    expect(resolveGtmId("G-12345678")).toBeNull();
    expect(resolveGtmId('GTM-1234"><script>alert(1)</script>')).toBeNull();
  });

  it("excludes auth token pages so single-use tokens never leak to analytics", () => {
    expect(isGtmExcludedPath("/reset-password")).toBe(true);
    expect(isGtmExcludedPath("/reset-password/token")).toBe(true);
    expect(isGtmExcludedPath("/verify-email")).toBe(true);
    expect(isGtmExcludedPath("/verify-email/done")).toBe(true);
    expect(isGtmExcludedPath(null)).toBe(true);
    expect(isGtmExcludedPath("")).toBe(true);

    expect(isGtmExcludedPath("/")).toBe(false);
    expect(isGtmExcludedPath("/dashboard")).toBe(false);
    expect(isGtmExcludedPath("/clients")).toBe(false);
    expect(isGtmExcludedPath("/docs/trust-accounting")).toBe(false);
    expect(isGtmExcludedPath("/sign-in")).toBe(false);
    expect(isGtmExcludedPath("/sign-up")).toBe(false);
  });
});
