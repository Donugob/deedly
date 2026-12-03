import { and, count, eq } from "drizzle-orm";
import {
  db as defaultDb,
  withChamberContext as defaultWithChamberContext,
  type AppDb,
  type ChamberTx,
} from "@/db";
import { auditLogs, chamberMemberships, chambers, users } from "@/db/schema";
import {
  escapeHtml,
  sendEmail as defaultSendEmail,
  type EmailSender,
} from "@/lib/email";
import { assertPermission, type ChamberRole } from "@/lib/rbac";

export interface TeamServiceDeps {
  dbClient?: AppDb;
  withChamber?: <T>(
    chamberId: string,
    fn: (tx: ChamberTx) => Promise<T>,
  ) => Promise<T>;
  sendEmail?: EmailSender;
}

async function countActivePrincipals(
  dbClient: AppDb,
  chamberId: string,
): Promise<number> {
  const [row] = await dbClient
    .select({ total: count() })
    .from(chamberMemberships)
    .where(
      and(
        eq(chamberMemberships.chamberId, chamberId),
        eq(chamberMemberships.role, "PRINCIPAL"),
        eq(chamberMemberships.isActive, true),
      ),
    );
  return row?.total ?? 0;
}

export async function addChamberMember(
  input: {
    chamberId: string;
    actorUserId: string;
    actorRole: ChamberRole;
    email: string;
    fullName: string;
    role: ChamberRole;
  },
  deps?: TeamServiceDeps,
) {
  assertPermission(input.actorRole, "team:manage");

  const dbClient = deps?.dbClient ?? defaultDb;
  const withChamber = deps?.withChamber ?? defaultWithChamberContext;
  const emailSender = deps?.sendEmail ?? defaultSendEmail;
  const normalizedEmail = input.email.trim().toLowerCase();

  const [chamber] = await dbClient
    .select()
    .from(chambers)
    .where(eq(chambers.id, input.chamberId))
    .limit(1);
  if (!chamber) {
    throw new Error("Chamber not found.");
  }

  let [targetUser] = await dbClient
    .select()
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (!targetUser) {
    [targetUser] = await dbClient
      .insert(users)
      .values({
        fullName: input.fullName.trim(),
        email: normalizedEmail,
        emailVerified: false,
      })
      .returning();
  }

  const [existingMembership] = await dbClient
    .select()
    .from(chamberMemberships)
    .where(
      and(
        eq(chamberMemberships.chamberId, input.chamberId),
        eq(chamberMemberships.userId, targetUser.id),
      ),
    )
    .limit(1);

  let membership: typeof chamberMemberships.$inferSelect;
  if (existingMembership) {
    [membership] = await dbClient
      .update(chamberMemberships)
      .set({
        role: input.role,
        isActive: true,
        updatedAt: new Date(),
      })
      .where(eq(chamberMemberships.id, existingMembership.id))
      .returning();
  } else {
    [membership] = await dbClient
      .insert(chamberMemberships)
      .values({
        chamberId: input.chamberId,
        userId: targetUser.id,
        role: input.role,
        isActive: true,
      })
      .returning();
  }

  await withChamber(input.chamberId, async (tx) => {
    await tx.insert(auditLogs).values({
      chamberId: input.chamberId,
      actorUserId: input.actorUserId,
      action: "TEAM_MEMBER_ADDED",
      targetTable: "chamber_memberships",
      targetId: membership.id,
      metadata: {
        memberUserId: targetUser.id,
        email: normalizedEmail,
        role: input.role,
      },
    });
  });

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
    "http://localhost:3000";

  // Best-effort invitation email
  try {
    await emailSender({
      to: normalizedEmail,
      subject: `[Deedly] You have been added to ${chamber.name}`,
      html: `
        <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#0f172a;max-width:560px;">
          <h2 style="margin:0 0 8px;font-size:18px;color:#1b365d;">Welcome to ${escapeHtml(chamber.name)} on Deedly</h2>
          <p style="font-size:14px;color:#334155;">You have been assigned the role of <strong>${escapeHtml(input.role)}</strong> in ${escapeHtml(chamber.name)}.</p>
          <p style="font-size:14px;color:#334155;">Sign in at <a href="${escapeHtml(appUrl)}/sign-in" style="color:#1b365d;font-weight:600;">${escapeHtml(appUrl)}/sign-in</a> using this email address.</p>
        </div>
      `,
      text: `You have been assigned the role of ${input.role} in ${chamber.name} on Deedly. Sign in at ${appUrl}/sign-in.`,
    });
  } catch {
    // Email delivery failure must not roll back RBAC membership assignment
  }

  return { membership, user: targetUser };
}

export async function updateMemberRole(
  input: {
    chamberId: string;
    actorUserId: string;
    actorRole: ChamberRole;
    membershipId: string;
    newRole: ChamberRole;
  },
  deps?: TeamServiceDeps,
) {
  assertPermission(input.actorRole, "team:manage");

  const dbClient = deps?.dbClient ?? defaultDb;
  const withChamber = deps?.withChamber ?? defaultWithChamberContext;

  const [existing] = await dbClient
    .select()
    .from(chamberMemberships)
    .where(
      and(
        eq(chamberMemberships.id, input.membershipId),
        eq(chamberMemberships.chamberId, input.chamberId),
      ),
    )
    .limit(1);

  if (!existing) {
    throw new Error("Team membership not found.");
  }

  if (
    existing.role === "PRINCIPAL" &&
    existing.isActive &&
    input.newRole !== "PRINCIPAL"
  ) {
    const activePrincipals = await countActivePrincipals(
      dbClient,
      input.chamberId,
    );
    if (activePrincipals <= 1) {
      throw new Error(
        "Cannot downgrade the last active Principal of the chamber. Assign another Principal first.",
      );
    }
  }

  const [updated] = await dbClient
    .update(chamberMemberships)
    .set({ role: input.newRole, updatedAt: new Date() })
    .where(eq(chamberMemberships.id, existing.id))
    .returning();

  await withChamber(input.chamberId, async (tx) => {
    await tx.insert(auditLogs).values({
      chamberId: input.chamberId,
      actorUserId: input.actorUserId,
      action: "TEAM_MEMBER_ROLE_CHANGED",
      targetTable: "chamber_memberships",
      targetId: updated.id,
      metadata: {
        memberUserId: existing.userId,
        previousRole: existing.role,
        newRole: input.newRole,
      },
    });
  });

  return updated;
}

export async function setMemberActiveStatus(
  input: {
    chamberId: string;
    actorUserId: string;
    actorRole: ChamberRole;
    membershipId: string;
    isActive: boolean;
  },
  deps?: TeamServiceDeps,
) {
  assertPermission(input.actorRole, "team:manage");

  const dbClient = deps?.dbClient ?? defaultDb;
  const withChamber = deps?.withChamber ?? defaultWithChamberContext;

  const [existing] = await dbClient
    .select()
    .from(chamberMemberships)
    .where(
      and(
        eq(chamberMemberships.id, input.membershipId),
        eq(chamberMemberships.chamberId, input.chamberId),
      ),
    )
    .limit(1);

  if (!existing) {
    throw new Error("Team membership not found.");
  }

  if (!input.isActive && existing.role === "PRINCIPAL" && existing.isActive) {
    const activePrincipals = await countActivePrincipals(
      dbClient,
      input.chamberId,
    );
    if (activePrincipals <= 1) {
      throw new Error(
        "Cannot deactivate the last active Principal of the chamber.",
      );
    }
  }

  const [updated] = await dbClient
    .update(chamberMemberships)
    .set({ isActive: input.isActive, updatedAt: new Date() })
    .where(eq(chamberMemberships.id, existing.id))
    .returning();

  await withChamber(input.chamberId, async (tx) => {
    await tx.insert(auditLogs).values({
      chamberId: input.chamberId,
      actorUserId: input.actorUserId,
      action: input.isActive
        ? "TEAM_MEMBER_REACTIVATED"
        : "TEAM_MEMBER_DEACTIVATED",
      targetTable: "chamber_memberships",
      targetId: updated.id,
      metadata: {
        memberUserId: existing.userId,
        role: existing.role,
      },
    });
  });

  return updated;
}
