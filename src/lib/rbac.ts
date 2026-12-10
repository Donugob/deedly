import { z } from "zod";

export const CHAMBER_ROLES = [
  "PRINCIPAL",
  "ASSOCIATE",
  "CLERK",
  "ACCOUNTANT",
] as const;

export type ChamberRole = (typeof CHAMBER_ROLES)[number];

export const CUSTOMIZABLE_ROLES = [
  "ASSOCIATE",
  "CLERK",
  "ACCOUNTANT",
] as const;

export type CustomizableRole = (typeof CUSTOMIZABLE_ROLES)[number];

export const ALL_PERMISSIONS = [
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
] as const;

export type Permission = (typeof ALL_PERMISSIONS)[number];

const ALL_PERMISSION_SET = new Set<string>(ALL_PERMISSIONS);

/**
 * Fiduciary-critical permissions that remain strictly locked to Principal Counsel
 * so an admin can never lock themselves out or hand away immutable ledger reversals.
 */
export const PRINCIPAL_ONLY_PERMISSIONS: ReadonlySet<Permission> = new Set<Permission>([
  "chamber:manage",
  "team:manage",
  "ledger:void",
]);

/**
 * Baseline read permissions always included for active chamber staff so navigation
 * and core portfolio screens never break into partial dead-ends.
 */
const BASELINE_READ_PERMISSIONS: readonly Permission[] = [
  "client:read",
  "property:read",
  "tenancy:read",
];

export type ChamberRolePermissions = Partial<
  Record<CustomizableRole, Permission[]>
>;

export const DEFAULT_ROLE_PERMISSIONS: Record<
  ChamberRole,
  readonly Permission[]
> = {
  PRINCIPAL: [...ALL_PERMISSIONS],
  ASSOCIATE: [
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
  ],
  CLERK: [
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
  ],
  ACCOUNTANT: [
    "client:read",
    "property:read",
    "tenancy:read",
    "payment:log",
    "expense:log",
    "remittance:prepare",
    "remittance:approve",
    "audit:read_financial",
  ],
};

const DEFAULT_ROLE_PERMISSION_SETS: Record<
  ChamberRole,
  ReadonlySet<Permission>
> = {
  PRINCIPAL: new Set(DEFAULT_ROLE_PERMISSIONS.PRINCIPAL),
  ASSOCIATE: new Set(DEFAULT_ROLE_PERMISSIONS.ASSOCIATE),
  CLERK: new Set(DEFAULT_ROLE_PERMISSIONS.CLERK),
  ACCOUNTANT: new Set(DEFAULT_ROLE_PERMISSIONS.ACCOUNTANT),
};

export interface PermissionCapabilityItem {
  id: string;
  label: string;
  description: string;
  note?: string;
  permissions: readonly Permission[];
}

export interface PermissionCapabilityGroup {
  id: string;
  title: string;
  items: readonly PermissionCapabilityItem[];
}

/**
 * Plain-English capability toggles presented to Principals in Settings → Team & roles.
 */
export const PERMISSION_CAPABILITY_GROUPS: readonly PermissionCapabilityGroup[] =
  [
    {
      id: "portfolio",
      title: "Landlords & properties",
      items: [
        {
          id: "manage_portfolio",
          label: "Add & edit landlords, properties & units",
          description:
            "Create and update landlord profiles, property details, and rentable units.",
          permissions: ["client:write", "property:write", "unit:write"],
        },
        {
          id: "archive_portfolio",
          label: "Archive landlords & properties",
          description:
            "Hide inactive landlords or properties from active registers.",
          permissions: ["client:archive", "property:archive"],
        },
      ],
    },
    {
      id: "tenancies",
      title: "Tenants & leases",
      items: [
        {
          id: "manage_tenancies",
          label: "Assign tenants, edit leases & record move-outs",
          description:
            "Onboard new tenants, adjust rent terms, and terminate tenancies.",
          permissions: ["tenancy:write"],
        },
      ],
    },
    {
      id: "money",
      title: "Money & payouts",
      items: [
        {
          id: "log_payments",
          label: "Log rent payments & issue receipts",
          description:
            "Record incoming rent and generate official PDF receipts.",
          permissions: ["payment:log"],
        },
        {
          id: "log_expenses",
          label: "Record property expense deductions",
          description:
            "Log landlord-authorized repair or maintenance bills against landlord funds.",
          permissions: ["expense:log"],
        },
        {
          id: "prepare_remittances",
          label: "Prepare landlord payout statements",
          description:
            "Draft remittance statements bundling rent collected and deductions.",
          permissions: ["remittance:prepare"],
        },
        {
          id: "approve_remittances",
          label: "Approve & mark landlord payouts paid",
          description:
            "Approve drafted statements and record final bank transfer references.",
          permissions: ["remittance:approve", "remittance:prepare"],
        },
      ],
    },
    {
      id: "notices",
      title: "Legal notices",
      items: [
        {
          id: "read_notices",
          label: "View statutory notices & renewal timelines",
          description:
            "Open the Notices section and view notice history on tenant files.",
          permissions: ["notice:read"],
        },
        {
          id: "draft_notices",
          label: "Draft legal notices & renewal reminders",
          description:
            "Prepare rent demands, Notices to Quit, and 7-Day Intention drafts.",
          permissions: ["notice:draft", "notice:read"],
        },
        {
          id: "verify_notices",
          label: "Review, edit & approve statutory notices as Counsel",
          description:
            "Read, edit, and sign off on Notice to Quit and 7-Day Intention drafts before service, or withdraw served notices.",
          note: "Recommended only for qualified Counsel.",
          permissions: ["notice:verify", "notice:read"],
        },
        {
          id: "serve_notices",
          label: "Record notice service & proof of service",
          description:
            "Log service dates, delivery methods, and server names on verified notices.",
          permissions: ["notice:serve", "notice:read"],
        },
      ],
    },
    {
      id: "documents",
      title: "Documents & activity",
      items: [
        {
          id: "vault_read_financial",
          label: "View financial vouchers in Documents",
          description:
            "Open uploaded payment receipts, expense invoices, and payout statements in the private vault.",
          permissions: ["vault:read_financial"],
        },
        {
          id: "vault_read_all",
          label: "View all legal documents (not just financial vouchers)",
          description:
            "Open title deeds, tenancy agreements, notices, and proofs of service.",
          permissions: ["vault:read_all", "vault:read_financial"],
        },
        {
          id: "vault_write",
          label: "Upload documents to private vault",
          description:
            "Add scanned deeds, agreements, invoices, and proofs of service.",
          permissions: ["vault:write", "vault:read_financial"],
        },
        {
          id: "audit_read_financial",
          label: "View financial activity history",
          description:
            "Inspect payment, reversal, and landlord payout audit records.",
          permissions: ["audit:read_financial"],
        },
        {
          id: "audit_read_all",
          label: "View full chamber activity history",
          description:
            "Inspect all activity logs including notices, documents, and team changes.",
          permissions: ["audit:read_all", "audit:read_financial"],
        },
      ],
    },
  ];

/**
 * Strips Principal-only & unknown permissions, adds baseline reads, and expands
 * implicit dependencies so every saved role configuration is valid and safe.
 */
export function normalizeRolePermissions(
  _role: CustomizableRole,
  raw: readonly string[],
): Permission[] {
  const next = new Set<Permission>(BASELINE_READ_PERMISSIONS);

  for (const item of raw) {
    if (!ALL_PERMISSION_SET.has(item)) continue;
    const perm = item as Permission;
    if (PRINCIPAL_ONLY_PERMISSIONS.has(perm)) continue;
    next.add(perm);
  }

  // Implicit dependency expansion
  if (next.has("remittance:approve")) {
    next.add("remittance:prepare");
  }
  if (next.has("audit:read_all")) {
    next.add("audit:read_financial");
  }
  if (next.has("vault:read_all") || next.has("vault:write")) {
    next.add("vault:read_financial");
  }
  if (
    next.has("notice:draft") ||
    next.has("notice:verify") ||
    next.has("notice:serve")
  ) {
    next.add("notice:read");
  }

  return Array.from(next).sort();
}

const permissionEnumSchema = z.enum(ALL_PERMISSIONS);

export const chamberRolePermissionsSchema = z
  .object({
    ASSOCIATE: z.array(permissionEnumSchema).optional(),
    CLERK: z.array(permissionEnumSchema).optional(),
    ACCOUNTANT: z.array(permissionEnumSchema).optional(),
  })
  .strict()
  .transform((obj): ChamberRolePermissions => {
    const cleaned: ChamberRolePermissions = {};
    for (const role of CUSTOMIZABLE_ROLES) {
      const list = obj[role];
      if (Array.isArray(list)) {
        cleaned[role] = normalizeRolePermissions(role, list);
      }
    }
    return cleaned;
  });

export function resolveRolePermissions(
  role: ChamberRole,
  overrides?: ChamberRolePermissions | null,
): ReadonlySet<Permission> {
  if (role === "PRINCIPAL") {
    return DEFAULT_ROLE_PERMISSION_SETS.PRINCIPAL;
  }
  const customList = overrides?.[role];
  if (Array.isArray(customList)) {
    return new Set(normalizeRolePermissions(role, customList));
  }
  return DEFAULT_ROLE_PERMISSION_SETS[role];
}

export function isRoleCustomized(
  role: CustomizableRole,
  overrides?: ChamberRolePermissions | null,
): boolean {
  const customList = overrides?.[role];
  if (!Array.isArray(customList)) return false;
  const resolved = normalizeRolePermissions(role, customList);
  const defaults = normalizeRolePermissions(
    role,
    DEFAULT_ROLE_PERMISSIONS[role],
  );
  if (resolved.length !== defaults.length) return true;
  return resolved.some((perm, idx) => perm !== defaults[idx]);
}

export function hasPermission(
  role: ChamberRole,
  permission: Permission,
  overrides?: ChamberRolePermissions | null,
): boolean {
  return resolveRolePermissions(role, overrides).has(permission);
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
  overrides?: ChamberRolePermissions | null,
): void {
  if (!hasPermission(role, permission, overrides)) {
    throw new ForbiddenError(
      `Role ${role} is not permitted to perform ${permission}.`,
    );
  }
}

type PermissionCollection = ReadonlySet<Permission> | readonly Permission[];

function hasAnyPermission(
  perms: PermissionCollection,
  candidates: readonly Permission[],
): boolean {
  if (perms instanceof Set) {
    return candidates.some((p) => perms.has(p));
  }
  return candidates.some((p) => (perms as readonly Permission[]).includes(p));
}

function hasAllPermissions(
  perms: PermissionCollection,
  required: readonly Permission[],
): boolean {
  if (perms instanceof Set) {
    return required.every((p) => perms.has(p));
  }
  return required.every((p) => (perms as readonly Permission[]).includes(p));
}

export function canAccessVault(perms: PermissionCollection): boolean {
  return hasAnyPermission(perms, [
    "vault:read_all",
    "vault:read_financial",
    "vault:write",
  ]);
}

export function canAccessNotices(perms: PermissionCollection): boolean {
  return hasAnyPermission(perms, [
    "notice:read",
    "notice:draft",
    "notice:verify",
    "notice:serve",
  ]);
}

export function canAccessRemittances(perms: PermissionCollection): boolean {
  return hasAnyPermission(perms, [
    "remittance:prepare",
    "remittance:approve",
    "audit:read_financial",
    "audit:read_all",
  ]);
}

export function canAccessImport(perms: PermissionCollection): boolean {
  return hasAllPermissions(perms, [
    "client:write",
    "property:write",
    "unit:write",
    "tenancy:write",
  ]);
}

export function canAccessAuditLogs(perms: PermissionCollection): boolean {
  return hasAnyPermission(perms, ["audit:read_all", "audit:read_financial"]);
}

export function canManageTeam(perms: PermissionCollection): boolean {
  return hasAnyPermission(perms, ["team:manage"]);
}

export function canManageChamber(perms: PermissionCollection): boolean {
  return hasAnyPermission(perms, ["chamber:manage"]);
}

export function canExportLedger(perms: PermissionCollection): boolean {
  return hasAnyPermission(perms, [
    "payment:log",
    "expense:log",
    "remittance:prepare",
    "remittance:approve",
    "audit:read_financial",
    "audit:read_all",
  ]);
}

export function canManageSamplePortfolio(perms: PermissionCollection): boolean {
  return hasAnyPermission(perms, ["chamber:manage"]);
}
