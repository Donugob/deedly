import { randomBytes } from "node:crypto";
import { and, count, eq, isNotNull, like, ne, sql } from "drizzle-orm";
import {
  db as defaultDb,
  withChamberContext as defaultWithChamberContext,
  type AppDb,
  type ChamberTx,
} from "@/db";
import {
  accounts,
  auditLogs,
  chamberMemberships,
  chambers,
  users,
  verifications,
} from "@/db/schema";
import {
  resolveAppUrl,
  sendEmail as defaultSendEmail,
  type EmailSender,
} from "@/lib/email";
import {
  renderTeamAddedExistingEmail,
  renderTeamInviteEmail,
} from "@/lib/email-templates";
import {
  assertPermission,
  chamberRolePermissionsSchema,
  type ChamberRole,
  type ChamberRolePermissions,
} from "@/lib/rbac";

const INVITE_TOKEN_TTL_HOURS = 72;

export interface TeamServiceDeps {
  dbClient?: AppDb;
  withChamber?: <T>(
    chamberId: string,
    fn: (tx: ChamberTx) => Promise<T>,
  ) => Promise<T>;
  sendEmail?: EmailSender;
}

async function countActivePrincipals(
  dbClient: Pick<AppDb, "select">,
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

async function countOtherActiveMemberships(
  dbClient: Pick<AppDb, "select">,
  userId: string,
  excludeChamberId: string,
): Promise<number> {
  const [row] = await dbClient
    .select({ total: count() })
    .from(chamberMemberships)
    .where(
      and(
        eq(chamberMemberships.userId, userId),
        ne(chamberMemberships.chamberId, excludeChamberId),
        eq(chamberMemberships.isActive, true),
      ),
    );
  return row?.total ?? 0;
}

async function userHasCredentialPassword(
  dbClient: AppDb,
  userId: string,
): Promise<boolean> {
  const [row] = await dbClient
    .select({ id: accounts.id })
    .from(accounts)
    .where(
      and(
        eq(accounts.userId, userId),
        eq(accounts.providerId, "credential"),
        isNotNull(accounts.password),
      ),
    )
    .limit(1);
  return Boolean(row);
}

/**
 * Generates a Better Auth-compatible single-use password setup token stored in `verifications`.
 * Invalidates any prior pending reset/invite tokens for the same user.
 */
async function createInvitePasswordToken(
  dbClient: AppDb,
  userId: string,
  chamberId: string,
): Promise<{ token: string; inviteUrl: string }> {
  const otherMemberships = await countOtherActiveMemberships(
    dbClient,
    userId,
    chamberId,
  );
  if (otherMemberships === 0) {
    await dbClient
      .delete(verifications)
      .where(
        and(
          eq(verifications.value, userId),
          like(verifications.identifier, "reset-password:%"),
        ),
      );
  }

  const token = randomBytes(24).toString("base64url");
  const expiresAt = new Date(
    Date.now() + INVITE_TOKEN_TTL_HOURS * 60 * 60 * 1000,
  );

  await dbClient.insert(verifications).values({
    identifier: `reset-password:${token}`,
    value: userId,
    expiresAt,
  });

  const appUrl = resolveAppUrl();
  const inviteUrl = `${appUrl}/reset-password?token=${encodeURIComponent(token)}&mode=invite`;

  return { token, inviteUrl };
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

  const [[chamber], [actor]] = await Promise.all([
    dbClient
      .select()
      .from(chambers)
      .where(eq(chambers.id, input.chamberId))
      .limit(1),
    dbClient
      .select({ fullName: users.fullName })
      .from(users)
      .where(eq(users.id, input.actorUserId))
      .limit(1),
  ]);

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

  const hasPassword = await userHasCredentialPassword(dbClient, targetUser.id);
  let inviteUrl: string | null = null;
  let emailSent = false;
  let emailSkippedReason: string | undefined;

  if (!hasPassword) {
    const generated = await createInvitePasswordToken(
      dbClient,
      targetUser.id,
      input.chamberId,
    );
    inviteUrl = generated.inviteUrl;

    try {
      const rendered = renderTeamInviteEmail({
        recipientName: targetUser.fullName,
        chamberName: chamber.name,
        inviterName: actor?.fullName ?? null,
        role: input.role,
        inviteUrl,
        expiresHours: INVITE_TOKEN_TTL_HOURS,
      });
      const res = await emailSender({
        to: normalizedEmail,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        tags: ["team-invite"],
      });
      emailSent = res.sent;
      emailSkippedReason = res.skippedReason;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Unable to deliver email right now.";
      console.error("[Deedly] Team invite email failed:", msg);
      emailSkippedReason = msg;
    }
  } else {
    const signInUrl = `${resolveAppUrl()}/sign-in`;
    try {
      const rendered = renderTeamAddedExistingEmail({
        recipientName: targetUser.fullName,
        chamberName: chamber.name,
        inviterName: actor?.fullName ?? null,
        role: input.role,
        signInUrl,
      });
      const res = await emailSender({
        to: normalizedEmail,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        tags: ["team-added"],
      });
      emailSent = res.sent;
      emailSkippedReason = res.skippedReason;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Unable to deliver email right now.";
      console.error("[Deedly] Team added email failed:", msg);
      emailSkippedReason = msg;
    }
  }

  return {
    membership,
    user: targetUser,
    needsPasswordSetup: !hasPassword,
    inviteUrl,
    emailSent,
    emailSkippedReason,
  };
}

export async function resendChamberMemberInvite(
  input: {
    chamberId: string;
    actorUserId: string;
    actorRole: ChamberRole;
    membershipId: string;
  },
  deps?: TeamServiceDeps,
) {
  assertPermission(input.actorRole, "team:manage");

  const dbClient = deps?.dbClient ?? defaultDb;
  const withChamber = deps?.withChamber ?? defaultWithChamberContext;
  const emailSender = deps?.sendEmail ?? defaultSendEmail;

  const [[row], [chamber], [actor]] = await Promise.all([
    dbClient
      .select({
        membership: chamberMemberships,
        user: users,
      })
      .from(chamberMemberships)
      .innerJoin(users, eq(users.id, chamberMemberships.userId))
      .where(
        and(
          eq(chamberMemberships.id, input.membershipId),
          eq(chamberMemberships.chamberId, input.chamberId),
        ),
      )
      .limit(1),
    dbClient
      .select()
      .from(chambers)
      .where(eq(chambers.id, input.chamberId))
      .limit(1),
    dbClient
      .select({ fullName: users.fullName })
      .from(users)
      .where(eq(users.id, input.actorUserId))
      .limit(1),
  ]);

  if (!row || !chamber) {
    throw new Error("Team membership not found.");
  }

  if (!row.membership.isActive) {
    throw new Error("Reactivate this team member before resending an invite.");
  }

  const hasPassword = await userHasCredentialPassword(dbClient, row.user.id);
  if (hasPassword) {
    throw new Error(
      "This team member already has a password and can sign in normally.",
    );
  }

  const { inviteUrl } = await createInvitePasswordToken(
    dbClient,
    row.user.id,
    input.chamberId,
  );

  await withChamber(input.chamberId, async (tx) => {
    await tx.insert(auditLogs).values({
      chamberId: input.chamberId,
      actorUserId: input.actorUserId,
      action: "TEAM_MEMBER_INVITE_RESENT",
      targetTable: "chamber_memberships",
      targetId: row.membership.id,
      metadata: {
        memberUserId: row.user.id,
        email: row.user.email,
        role: row.membership.role,
      },
    });
  });

  let emailSent = false;
  let emailSkippedReason: string | undefined;

  try {
    const rendered = renderTeamInviteEmail({
      recipientName: row.user.fullName,
      chamberName: chamber.name,
      inviterName: actor?.fullName ?? null,
      role: row.membership.role as ChamberRole,
      inviteUrl,
      expiresHours: INVITE_TOKEN_TTL_HOURS,
    });
    const res = await emailSender({
      to: row.user.email,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      tags: ["team-invite"],
    });
    emailSent = res.sent;
    emailSkippedReason = res.skippedReason;
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Unable to deliver email right now.";
    console.error("[Deedly] Team invite resend failed:", msg);
    emailSkippedReason = msg;
  }

  return {
    inviteUrl,
    email: row.user.email,
    fullName: row.user.fullName,
    emailSent,
    emailSkippedReason,
  };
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

  const { existing, updated } = await dbClient.transaction(async (tx) => {
    // Lock chamber row to serialize concurrent last-Principal checks
    await tx.execute(sql`
      SELECT id FROM chambers WHERE id = ${input.chamberId}::uuid FOR UPDATE
    `);

    const [found] = await tx
      .select()
      .from(chamberMemberships)
      .where(
        and(
          eq(chamberMemberships.id, input.membershipId),
          eq(chamberMemberships.chamberId, input.chamberId),
        ),
      )
      .limit(1);

    if (!found) {
      throw new Error("Team membership not found.");
    }

    if (
      found.role === "PRINCIPAL" &&
      found.isActive &&
      input.newRole !== "PRINCIPAL"
    ) {
      const activePrincipals = await countActivePrincipals(tx, input.chamberId);
      if (activePrincipals <= 1) {
        throw new Error(
          "Cannot downgrade the last active Principal of the chamber. Assign another Principal first.",
        );
      }
    }

    const [next] = await tx
      .update(chamberMemberships)
      .set({ role: input.newRole, updatedAt: new Date() })
      .where(eq(chamberMemberships.id, found.id))
      .returning();

    return { existing: found, updated: next };
  });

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

  const { existing, updated } = await dbClient.transaction(async (tx) => {
    // Lock chamber row to serialize concurrent last-Principal checks
    await tx.execute(sql`
      SELECT id FROM chambers WHERE id = ${input.chamberId}::uuid FOR UPDATE
    `);

    const [found] = await tx
      .select()
      .from(chamberMemberships)
      .where(
        and(
          eq(chamberMemberships.id, input.membershipId),
          eq(chamberMemberships.chamberId, input.chamberId),
        ),
      )
      .limit(1);

    if (!found) {
      throw new Error("Team membership not found.");
    }

    if (!input.isActive && found.role === "PRINCIPAL" && found.isActive) {
      const activePrincipals = await countActivePrincipals(tx, input.chamberId);
      if (activePrincipals <= 1) {
        throw new Error(
          "Cannot deactivate the last active Principal of the chamber.",
        );
      }
    }

    if (!input.isActive) {
      // Only invalidate unused invite setup tokens when the user has NO password
      // and NO other active chamber memberships (prevents cross-tenant reset sabotage).
      const [hasPassword, otherMemberships] = await Promise.all([
        userHasCredentialPassword(tx as unknown as AppDb, found.userId),
        countOtherActiveMemberships(tx, found.userId, input.chamberId),
      ]);
      if (!hasPassword && otherMemberships === 0) {
        await tx
          .delete(verifications)
          .where(
            and(
              eq(verifications.value, found.userId),
              like(verifications.identifier, "reset-password:%"),
            ),
          );
      }
    }

    const [next] = await tx
      .update(chamberMemberships)
      .set({ isActive: input.isActive, updatedAt: new Date() })
      .where(eq(chamberMemberships.id, found.id))
      .returning();

    return { existing: found, updated: next };
  });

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

export async function cancelPendingMemberInvite(
  input: {
    chamberId: string;
    actorUserId: string;
    actorRole: ChamberRole;
    membershipId: string;
  },
  deps?: TeamServiceDeps,
) {
  assertPermission(input.actorRole, "team:manage");

  const dbClient = deps?.dbClient ?? defaultDb;
  const withChamber = deps?.withChamber ?? defaultWithChamberContext;

  const [row] = await dbClient
    .select({
      membership: chamberMemberships,
      user: users,
    })
    .from(chamberMemberships)
    .innerJoin(users, eq(users.id, chamberMemberships.userId))
    .where(
      and(
        eq(chamberMemberships.id, input.membershipId),
        eq(chamberMemberships.chamberId, input.chamberId),
      ),
    )
    .limit(1);

  if (!row) {
    throw new Error("Team membership not found.");
  }

  const hasPassword = await userHasCredentialPassword(dbClient, row.user.id);
  if (hasPassword) {
    throw new Error(
      "This member has already activated their account. Use Deactivate instead to preserve audit history.",
    );
  }

  const hasAuditHistory = await withChamber(input.chamberId, async (tx) => {
    const [existingAudit] = await tx
      .select({ id: auditLogs.id })
      .from(auditLogs)
      .where(
        and(
          eq(auditLogs.chamberId, input.chamberId),
          eq(auditLogs.actorUserId, row.user.id),
        ),
      )
      .limit(1);
    return Boolean(existingAudit);
  });

  if (hasAuditHistory) {
    throw new Error(
      "This member has historical activity in the chamber. Use Deactivate instead.",
    );
  }

  const otherMemberships = await countOtherActiveMemberships(
    dbClient,
    row.user.id,
    input.chamberId,
  );
  if (otherMemberships === 0) {
    await dbClient
      .delete(verifications)
      .where(
        and(
          eq(verifications.value, row.user.id),
          like(verifications.identifier, "reset-password:%"),
        ),
      );
  }

  await dbClient
    .delete(chamberMemberships)
    .where(eq(chamberMemberships.id, row.membership.id));

  await withChamber(input.chamberId, async (tx) => {
    await tx.insert(auditLogs).values({
      chamberId: input.chamberId,
      actorUserId: input.actorUserId,
      action: "TEAM_MEMBER_INVITE_CANCELLED",
      targetTable: "chamber_memberships",
      targetId: row.membership.id,
      metadata: {
        memberUserId: row.user.id,
        email: row.user.email,
        role: row.membership.role,
      },
    });
  });

  return { cancelledEmail: row.user.email };
}

export async function updateChamberRolePermissions(
  input: {
    chamberId: string;
    actorUserId: string;
    actorRole: ChamberRole;
    rolePermissions: ChamberRolePermissions | null;
  },
  deps?: TeamServiceDeps,
) {
  assertPermission(input.actorRole, "team:manage");

  const dbClient = deps?.dbClient ?? defaultDb;
  const withChamber = deps?.withChamber ?? defaultWithChamberContext;

  const [chamber] = await dbClient
    .select({ id: chambers.id, rolePermissions: chambers.rolePermissions })
    .from(chambers)
    .where(eq(chambers.id, input.chamberId))
    .limit(1);

  if (!chamber) {
    throw new Error("Chamber not found.");
  }

  let normalized: ChamberRolePermissions | null = null;
  if (input.rolePermissions !== null) {
    const parsed = chamberRolePermissionsSchema.safeParse(input.rolePermissions);
    if (!parsed.success) {
      throw new Error("Invalid role permissions configuration.");
    }
    normalized = Object.keys(parsed.data).length > 0 ? parsed.data : null;
  }

  await dbClient
    .update(chambers)
    .set({
      rolePermissions: normalized,
      updatedAt: new Date(),
    })
    .where(eq(chambers.id, input.chamberId));

  await withChamber(input.chamberId, async (tx) => {
    await tx.insert(auditLogs).values({
      chamberId: input.chamberId,
      actorUserId: input.actorUserId,
      action: "ROLE_PERMISSIONS_UPDATED",
      targetTable: "chambers",
      targetId: input.chamberId,
      metadata: {
        previous: chamber.rolePermissions ?? null,
        next: normalized,
      },
    });
  });

  return normalized;
}
