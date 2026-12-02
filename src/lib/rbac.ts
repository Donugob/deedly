export const CHAMBER_ROLES = [
  "PRINCIPAL",
  "ASSOCIATE",
  "CLERK",
  "ACCOUNTANT",
] as const;

export type ChamberRole = (typeof CHAMBER_ROLES)[number];

export type Permission =
  | "chamber:manage"
  | "team:manage"
  | "client:read"
  | "client:write"
  | "client:archive"
  | "property:read"
  | "property:write"
  | "property:archive"
  | "unit:write"
  | "tenancy:read"
  | "tenancy:write"
  | "payment:log"
  | "expense:log"
  | "remittance:prepare"
  | "remittance:approve"
  | "ledger:void"
  | "notice:read"
  | "notice:draft"
  | "notice:verify"
  | "notice:serve"
  | "vault:read_all"
  | "vault:read_financial"
  | "vault:write"
  | "audit:read_all"
  | "audit:read_financial";

const ROLE_PERMISSIONS: Record<ChamberRole, ReadonlySet<Permission>> = {
  PRINCIPAL: new Set<Permission>([
    "chamber:manage",
    "team:manage",
    "client:read",
    "client:write",
    "client:archive",
    "property:read",
    "property:write",
    "property:archive",
    "unit:write",
    "tenancy:read",
    "tenancy:write",
    "payment:log",
    "expense:log",
    "remittance:prepare",
    "remittance:approve",
    "ledger:void",
    "notice:read",
    "notice:draft",
    "notice:verify",
    "notice:serve",
    "vault:read_all",
    "vault:read_financial",
    "vault:write",
    "audit:read_all",
    "audit:read_financial",
  ]),
  ASSOCIATE: new Set<Permission>([
    "client:read",
    "client:write",
    "property:read",
    "property:write",
    "unit:write",
    "tenancy:read",
    "tenancy:write",
    "payment:log",
    "expense:log",
    "notice:read",
    "notice:draft",
    "notice:verify",
    "notice:serve",
    "vault:read_all",
    "vault:read_financial",
    "vault:write",
  ]),
  CLERK: new Set<Permission>([
    "client:read",
    "client:write",
    "property:read",
    "property:write",
    "unit:write",
    "tenancy:read",
    "payment:log",
    "expense:log",
    "notice:read",
    "notice:draft",
    "notice:serve",
    "vault:read_all",
    "vault:read_financial",
    "vault:write",
  ]),
  ACCOUNTANT: new Set<Permission>([
    "client:read",
    "property:read",
    "tenancy:read",
    "payment:log",
    "expense:log",
    "remittance:prepare",
    "remittance:approve",
    "notice:read",
    "vault:read_financial",
    "audit:read_financial",
  ]),
};

export function hasPermission(role: ChamberRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.has(permission) ?? false;
}

export class ForbiddenError extends Error {
  readonly statusCode = 403;
  constructor(message = "You do not have permission to perform this action.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export function assertPermission(
  role: ChamberRole,
  permission: Permission,
): void {
  if (!hasPermission(role, permission)) {
    throw new ForbiddenError(
      `Role ${role} is not permitted to perform ${permission}.`,
    );
  }
}
