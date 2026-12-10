import { describe, expect, it } from "vitest";
import {
  ALL_PERMISSIONS,
  assertPermission,
  canAccessAuditLogs,
  canAccessImport,
  canAccessNotices,
  canAccessRemittances,
  canAccessVault,
  canExportLedger,
  canManageChamber,
  canManageSamplePortfolio,
  canManageTeam,
  DEFAULT_ROLE_PERMISSIONS,
  ForbiddenError,
  hasPermission,
  isRoleCustomized,
  normalizeRolePermissions,
  resolveRolePermissions,
  type ChamberRolePermissions,
} from "@/lib/rbac";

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

describe("Customizable per-chamber role permissions", () => {
  it("keeps PRINCIPAL immutable with all 25 permissions regardless of overrides", () => {
    const maliciousOverrides = {
      PRINCIPAL: [],
      CLERK: ["payment:log"],
    } as unknown as ChamberRolePermissions;

    const resolved = resolveRolePermissions("PRINCIPAL", maliciousOverrides);
    expect(resolved.size).toBe(ALL_PERMISSIONS.length);
    for (const perm of ALL_PERMISSIONS) {
      expect(hasPermission("PRINCIPAL", perm, maliciousOverrides)).toBe(true);
    }
  });

  it("strips Principal-only locked permissions from customizable roles", () => {
    const normalized = normalizeRolePermissions("CLERK", [
      "chamber:manage",
      "team:manage",
      "ledger:void",
      "payment:log",
    ]);

    expect(normalized).not.toContain("chamber:manage");
    expect(normalized).not.toContain("team:manage");
    expect(normalized).not.toContain("ledger:void");
    expect(normalized).toContain("payment:log");
    // Baseline reads are always included; notices & vault are opt-in
    expect(normalized).toContain("client:read");
    expect(normalized).toContain("property:read");
    expect(normalized).toContain("tenancy:read");
    expect(normalized).not.toContain("notice:read");
    expect(normalized).not.toContain("vault:read_financial");
  });

  it("expands implicit permission dependencies automatically", () => {
    const normalized = normalizeRolePermissions("ASSOCIATE", [
      "remittance:approve",
      "audit:read_all",
      "vault:read_all",
      "notice:draft",
    ]);

    expect(normalized).toContain("remittance:prepare");
    expect(normalized).toContain("audit:read_financial");
    expect(normalized).toContain("vault:read_financial");
    expect(normalized).toContain("notice:read");
  });

  it("computes role-aware UI capability helpers accurately across all 4 roles", () => {
    const principal = resolveRolePermissions("PRINCIPAL");
    const associate = resolveRolePermissions("ASSOCIATE");
    const clerk = resolveRolePermissions("CLERK");
    const accountant = resolveRolePermissions("ACCOUNTANT");

    // Accountant focuses on money/portfolio — no Notices, Documents, Import, or Team by default
    expect(canAccessVault(accountant)).toBe(false);
    expect(canAccessNotices(accountant)).toBe(false);
    expect(canAccessRemittances(accountant)).toBe(true);
    expect(canAccessAuditLogs(accountant)).toBe(true);
    expect(canAccessImport(accountant)).toBe(false);
    expect(canManageTeam(accountant)).toBe(false);
    expect(canManageChamber(accountant)).toBe(false);
    expect(canExportLedger(accountant)).toBe(true);
    expect(canManageSamplePortfolio(accountant)).toBe(false);

    // Clerk has notices & vault, but no remittances, import, audit, or sample-portfolio wipe
    expect(canAccessVault(clerk)).toBe(true);
    expect(canAccessNotices(clerk)).toBe(true);
    expect(canAccessRemittances(clerk)).toBe(false);
    expect(canAccessAuditLogs(clerk)).toBe(false);
    expect(canAccessImport(clerk)).toBe(false);
    expect(canManageSamplePortfolio(clerk)).toBe(false);

    // Associate has notices, vault, import, but no remittances/audit/team/sample-wipe
    expect(canAccessVault(associate)).toBe(true);
    expect(canAccessNotices(associate)).toBe(true);
    expect(canAccessRemittances(associate)).toBe(false);
    expect(canAccessImport(associate)).toBe(true);
    expect(canManageTeam(associate)).toBe(false);
    expect(canManageSamplePortfolio(associate)).toBe(false);

    // Principal has everything
    expect(canAccessVault(principal)).toBe(true);
    expect(canAccessNotices(principal)).toBe(true);
    expect(canAccessRemittances(principal)).toBe(true);
    expect(canAccessImport(principal)).toBe(true);
    expect(canAccessAuditLogs(principal)).toBe(true);
    expect(canManageTeam(principal)).toBe(true);
    expect(canManageChamber(principal)).toBe(true);
    expect(canManageSamplePortfolio(principal)).toBe(true);

    // Customizing Accountant to grant vault:read_financial enables Documents cleanly
    const accountantWithVault = resolveRolePermissions("ACCOUNTANT", {
      ACCOUNTANT: [
        ...DEFAULT_ROLE_PERMISSIONS.ACCOUNTANT,
        "vault:read_financial",
      ],
    });
    expect(canAccessVault(accountantWithVault)).toBe(true);
  });

  it("applies chamber-specific overrides in hasPermission and assertPermission", () => {
    const overrides: ChamberRolePermissions = {
      CLERK: normalizeRolePermissions("CLERK", [
        ...DEFAULT_ROLE_PERMISSIONS.CLERK,
        "tenancy:write",
        "remittance:prepare",
      ]),
    };

    // Without overrides, CLERK cannot write tenancies or prepare remittances
    expect(hasPermission("CLERK", "tenancy:write")).toBe(false);
    expect(() => assertPermission("CLERK", "tenancy:write")).toThrow(ForbiddenError);

    // With chamber overrides, CLERK can write tenancies & prepare remittances, still cannot void ledger
    expect(hasPermission("CLERK", "tenancy:write", overrides)).toBe(true);
    expect(() => assertPermission("CLERK", "tenancy:write", overrides)).not.toThrow();
    expect(hasPermission("CLERK", "remittance:prepare", overrides)).toBe(true);
    expect(hasPermission("CLERK", "ledger:void", overrides)).toBe(false);

    // Unmentioned roles fall back to canonical defaults
    expect(hasPermission("ASSOCIATE", "notice:verify", overrides)).toBe(true);
    expect(hasPermission("ACCOUNTANT", "notice:verify", overrides)).toBe(false);
  });

  it("accurately detects whether a role is customized vs default", () => {
    expect(isRoleCustomized("CLERK", null)).toBe(false);
    expect(isRoleCustomized("CLERK", {})).toBe(false);
    expect(
      isRoleCustomized("CLERK", {
        CLERK: [...DEFAULT_ROLE_PERMISSIONS.CLERK],
      }),
    ).toBe(false);

    expect(
      isRoleCustomized("CLERK", {
        CLERK: normalizeRolePermissions("CLERK", [
          ...DEFAULT_ROLE_PERMISSIONS.CLERK,
          "tenancy:write",
        ]),
      }),
    ).toBe(true);
  });
});
