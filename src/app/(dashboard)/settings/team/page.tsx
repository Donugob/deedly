import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { db } from "@/db";
import { chamberMemberships, users } from "@/db/schema";
import { hasPermission, type ChamberRole } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { TeamManager } from "@/modules/team/team-manager";

export default async function TeamSettingsPage() {
  const ctx = await requireChamberContext();
  const canManage = hasPermission(ctx.role, "team:manage");

  const rows = await db
    .select({
      membershipId: chamberMemberships.id,
      userId: users.id,
      fullName: users.fullName,
      email: users.email,
      role: chamberMemberships.role,
      isActive: chamberMemberships.isActive,
      createdAt: chamberMemberships.createdAt,
    })
    .from(chamberMemberships)
    .innerJoin(users, eq(users.id, chamberMemberships.userId))
    .where(eq(chamberMemberships.chamberId, ctx.chamber.id))
    .orderBy(asc(chamberMemberships.createdAt));

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="border-b border-[var(--border-hairline)] pb-4">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <Link
            href="/settings"
            className="text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          >
            Chamber profile
          </Link>
          <span className="font-semibold text-[var(--accent-chambers)]">
            Team &amp; roles
          </span>
          <Link
            href="/settings/audit-logs"
            className="text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          >
            Audit logs
          </Link>
        </div>
        <h1 className="mt-2 font-display text-2xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)] sm:text-[26px]">
          Team &amp; RBAC permissions
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
          Manage Principal, Associate, Litigation Clerk, and Accountant access
          for {ctx.chamber.name}. At least one active Principal must always
          remain assigned.
        </p>
      </div>

      <TeamManager
        members={rows.map((r) => ({
          membershipId: r.membershipId,
          userId: r.userId,
          fullName: r.fullName,
          email: r.email,
          role: r.role as ChamberRole,
          isActive: r.isActive,
          joinedDate: r.createdAt.toISOString().slice(0, 10),
        }))}
        canManage={canManage}
        currentUserId={ctx.user.id}
      />
    </div>
  );
}
