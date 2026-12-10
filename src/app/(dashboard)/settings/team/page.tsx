import { and, asc, eq, isNotNull } from "drizzle-orm";
import { SettingsNav } from "@/components/layout/settings-nav";
import { AccessDenied } from "@/components/ui/access-denied";
import { db } from "@/db";
import { accounts, chamberMemberships, users } from "@/db/schema";
import { formatDisplayDate } from "@/lib/dates";
import {
  canAccessAuditLogs,
  canAccessImport,
  canManageChamber,
  canManageTeam,
  type ChamberRole,
} from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { RolePermissionsEditor } from "@/modules/team/role-permissions-editor";
import { TeamManager } from "@/modules/team/team-manager";

export default async function TeamSettingsPage() {
  const ctx = await requireChamberContext();
  if (!canManageTeam(ctx.permissions)) {
    return (
      <AccessDenied
        role={ctx.role}
        section="Team & roles"
        description="Inviting staff, revoking access, and customizing role permissions are restricted to Principal Counsel."
        backHref="/settings/account"
        backLabel="Back to my account"
      />
    );
  }
  const canManage = true;

  const rows = await db
    .select({
      membershipId: chamberMemberships.id,
      userId: users.id,
      fullName: users.fullName,
      email: users.email,
      role: chamberMemberships.role,
      isActive: chamberMemberships.isActive,
      createdAt: chamberMemberships.createdAt,
      credentialAccountId: accounts.id,
    })
    .from(chamberMemberships)
    .innerJoin(users, eq(users.id, chamberMemberships.userId))
    .leftJoin(
      accounts,
      and(
        eq(accounts.userId, users.id),
        eq(accounts.providerId, "credential"),
        isNotNull(accounts.password),
      ),
    )
    .where(eq(chamberMemberships.chamberId, ctx.chamber.id))
    .orderBy(asc(chamberMemberships.createdAt));

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div className="space-y-4">
        <SettingsNav
          active="team"
          canManageChamber={canManageChamber(ctx.permissions)}
          canManageTeam={true}
          canImport={canAccessImport(ctx.permissions)}
          canReadAudit={canAccessAuditLogs(ctx.permissions)}
        />
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[28px]">
            Team &amp; staff access
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Manage Principal, Associate, Clerk, and Accountant access for{" "}
            {ctx.chamber.name}. At least one active Principal must always remain
            assigned.
          </p>
        </div>
      </div>

      <TeamManager
        members={rows.map((r) => ({
          membershipId: r.membershipId,
          userId: r.userId,
          fullName: r.fullName,
          email: r.email,
          role: r.role as ChamberRole,
          isActive: r.isActive,
          hasPassword: Boolean(r.credentialAccountId),
          joinedDate: formatDisplayDate(r.createdAt.toISOString().slice(0, 10)),
        }))}
        canManage={canManage}
        currentUserId={ctx.user.id}
      />

      <RolePermissionsEditor
        initialOverrides={ctx.chamber.rolePermissions ?? null}
        canManage={canManage}
      />
    </div>
  );
}
