import { describe, expect, it } from "vitest";
import { assertPermission, ForbiddenError, hasPermission } from "@/lib/rbac";

describe("RBAC canonical 4-role permission matrix", () => {
  it("restricts ledger voiding and chamber management strictly to PRINCIPAL", () => {
    expect(hasPermission("PRINCIPAL", "ledger:void")).toBe(true);
    expect(hasPermission("ASSOCIATE", "ledger:void")).toBe(false);
    expect(hasPermission("CLERK", "ledger:void")).toBe(false);
    expect(hasPermission("ACCOUNTANT", "ledger:void")).toBe(false);

    expect(hasPermission("PRINCIPAL", "chamber:manage")).toBe(true);
    expect(hasPermission("ASSOCIATE", "chamber:manage")).toBe(false);
    expect(hasPermission("CLERK", "chamber:manage")).toBe(false);
    expect(hasPermission("ACCOUNTANT", "chamber:manage")).toBe(false);
  });

  it("restricts remittance approval to PRINCIPAL and ACCOUNTANT", () => {
    expect(hasPermission("PRINCIPAL", "remittance:approve")).toBe(true);
    expect(hasPermission("ACCOUNTANT", "remittance:approve")).toBe(true);
    expect(hasPermission("ASSOCIATE", "remittance:approve")).toBe(false);
    expect(hasPermission("CLERK", "remittance:approve")).toBe(false);
  });

  it("allows ASSOCIATE and PRINCIPAL to verify statutory notices, not CLERK or ACCOUNTANT", () => {
    expect(hasPermission("PRINCIPAL", "notice:verify")).toBe(true);
    expect(hasPermission("ASSOCIATE", "notice:verify")).toBe(true);
    expect(hasPermission("CLERK", "notice:verify")).toBe(false);
    expect(hasPermission("ACCOUNTANT", "notice:verify")).toBe(false);
  });

  it("throws ForbiddenError when assertPermission fails", () => {
    expect(() => assertPermission("CLERK", "ledger:void")).toThrow(ForbiddenError);
    expect(() => assertPermission("PRINCIPAL", "ledger:void")).not.toThrow();
  });
});
