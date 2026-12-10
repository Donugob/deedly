import "dotenv/config";
import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { ChamberTx } from "@/db";
import { createDirectClient } from "@/db/direct";
import * as schema from "@/db/schema";
import {
  DEFAULT_ROLE_PERMISSIONS,
  hasPermission,
  normalizeRolePermissions,
} from "@/lib/rbac";
import {
  addChamberMember,
  cancelPendingMemberInvite,
  setMemberActiveStatus,
  updateChamberRolePermissions,
} from "@/modules/team/service";

const TEST_APP_URL =
  "postgresql://deedly_app:deedly_app_test_pw@localhost:5433/deedly_test";

describe("Multi-chamber memberships, airtight revocation, cancel invite & custom role permissions", () => {
  const app = createDirectClient(TEST_APP_URL);
  let chamberAId = "";
  let chamberBId = "";
  let principalAId = "";
  let principalBId = "";

  async function withChamber<T>(
    cid: string,
    fn: (tx: ChamberTx) => Promise<T>,
  ): Promise<T> {
    return app.db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT set_config('app.current_chamber_id', ${cid}, true)`,
      );
      return fn(tx as unknown as ChamberTx);
    });
  }

  beforeAll(async () => {
    const unique = crypto.randomUUID().slice(0, 8);

    const [pA] = await app.db
      .insert(schema.users)
      .values({
        fullName: "Principal Alpha",
        email: `principal-a-${unique}@deedly.local`,
        emailVerified: true,
      })
      .returning();
    principalAId = pA.id;

    const [pB] = await app.db
      .insert(schema.users)
      .values({
        fullName: "Principal Beta",
        email: `principal-b-${unique}@deedly.local`,
        emailVerified: true,
      })
      .returning();
    principalBId = pB.id;

    const [cA] = await app.db
      .insert(schema.chambers)
      .values({
        name: `Alpha Chambers ${unique}`,
        slug: `alpha-chambers-${unique}`,
        email: `alpha-${unique}@deedly.local`,
      })
      .returning();
    chamberAId = cA.id;

    const [cB] = await app.db
      .insert(schema.chambers)
      .values({
        name: `Beta Chambers ${unique}`,
        slug: `beta-chambers-${unique}`,
        email: `beta-${unique}@deedly.local`,
      })
      .returning();
    chamberBId = cB.id;

    await app.db.insert(schema.chamberMemberships).values([
      {
        chamberId: chamberAId,
        userId: principalAId,
        role: "PRINCIPAL",
        isActive: true,
      },
      {
        chamberId: chamberBId,
        userId: principalBId,
        role: "PRINCIPAL",
        isActive: true,
      },
    ]);
  });

  afterAll(async () => {
    await app.client.end();
  });

  it("allows one user to belong to multiple chambers with isolated RLS and revokes access cleanly", async () => {
    const unique = crypto.randomUUID().slice(0, 8);
    const sharedEmail = `shared-counsel-${unique}@deedly.local`;

    // Invite shared user into Chamber A as ASSOCIATE
    const addA = await addChamberMember(
      {
        chamberId: chamberAId,
        actorUserId: principalAId,
        actorRole: "PRINCIPAL",
        fullName: "Barr. Dual Member",
        email: sharedEmail,
        role: "ASSOCIATE",
      },
      {
        dbClient: app.db,
        withChamber,
        sendEmail: async () => ({ sent: true, id: "mock-a" }),
      },
    );

    // Invite the same email into Chamber B as CLERK
    const addB = await addChamberMember(
      {
        chamberId: chamberBId,
        actorUserId: principalBId,
        actorRole: "PRINCIPAL",
        fullName: "Barr. Dual Member",
        email: sharedEmail,
        role: "CLERK",
      },
      {
        dbClient: app.db,
        withChamber,
        sendEmail: async () => ({ sent: true, id: "mock-b" }),
      },
    );

    expect(addA.user.id).toBe(addB.user.id);
    expect(addA.membership.chamberId).toBe(chamberAId);
    expect(addB.membership.chamberId).toBe(chamberBId);

    // Ensure Chamber B's invite issued a reset-password token
    const bToken = new URL(addB.inviteUrl!).searchParams.get("token");
    expect(bToken).toBeTruthy();

    // Revoke membership in Chamber B -> must delete unused reset-password tokens
    // while keeping Chamber A's membership active and preserving audit logs
    const revoked = await setMemberActiveStatus(
      {
        chamberId: chamberBId,
        actorUserId: principalBId,
        actorRole: "PRINCIPAL",
        membershipId: addB.membership.id,
        isActive: false,
      },
      { dbClient: app.db, withChamber },
    );
    expect(revoked.isActive).toBe(false);

    // Security (H-6): revoking Chamber B must NOT delete the user's global
    // reset-password token while their Chamber A membership remains active.
    const [remainingToken] = await app.db
      .select()
      .from(schema.verifications)
      .where(eq(schema.verifications.identifier, `reset-password:${bToken}`));
    expect(remainingToken).toBeDefined();

    // Chamber A membership remains active and untouched
    const [membershipA] = await app.db
      .select()
      .from(schema.chamberMemberships)
      .where(eq(schema.chamberMemberships.id, addA.membership.id));
    expect(membershipA.isActive).toBe(true);

    // Audit log in Chamber B records TEAM_MEMBER_DEACTIVATED
    const bLogs = await withChamber(chamberBId, (tx) =>
      tx
        .select()
        .from(schema.auditLogs)
        .where(
          and(
            eq(schema.auditLogs.chamberId, chamberBId),
            eq(schema.auditLogs.action, "TEAM_MEMBER_DEACTIVATED"),
            eq(schema.auditLogs.targetId, addB.membership.id),
          ),
        ),
    );
    expect(bLogs.length).toBeGreaterThanOrEqual(1);
  });

  it("cancels an unactivated pending invite and rejects cancelling an activated member", async () => {
    const unique = crypto.randomUUID().slice(0, 8);
    const pendingEmail = `typo-invite-${unique}@deedly.local`;

    const invited = await addChamberMember(
      {
        chamberId: chamberAId,
        actorUserId: principalAId,
        actorRole: "PRINCIPAL",
        fullName: "Mistyped Clerk",
        email: pendingEmail,
        role: "CLERK",
      },
      {
        dbClient: app.db,
        withChamber,
        sendEmail: async () => ({ sent: true, id: "mock-typo" }),
      },
    );

    const token = new URL(invited.inviteUrl!).searchParams.get("token");
    expect(token).toBeTruthy();

    // Cancel pending invite removes membership + token
    const cancelled = await cancelPendingMemberInvite(
      {
        chamberId: chamberAId,
        actorUserId: principalAId,
        actorRole: "PRINCIPAL",
        membershipId: invited.membership.id,
      },
      { dbClient: app.db, withChamber },
    );
    expect(cancelled.cancelledEmail).toBe(pendingEmail);

    const [deletedMembership] = await app.db
      .select()
      .from(schema.chamberMemberships)
      .where(eq(schema.chamberMemberships.id, invited.membership.id));
    expect(deletedMembership).toBeUndefined();

    const [deletedToken] = await app.db
      .select()
      .from(schema.verifications)
      .where(eq(schema.verifications.identifier, `reset-password:${token}`));
    expect(deletedToken).toBeUndefined();

    // Now test that cancelling an activated user (has credential account) is rejected
    const activeEmail = `active-clerk-${unique}@deedly.local`;
    const activeInvited = await addChamberMember(
      {
        chamberId: chamberAId,
        actorUserId: principalAId,
        actorRole: "PRINCIPAL",
        fullName: "Active Clerk",
        email: activeEmail,
        role: "CLERK",
      },
      {
        dbClient: app.db,
        withChamber,
        sendEmail: async () => ({ sent: true, id: "mock-active" }),
      },
    );

    // Simulate user completing password setup (credential account with password)
    await app.db.insert(schema.accounts).values({
      userId: activeInvited.user.id,
      accountId: activeInvited.user.id,
      providerId: "credential",
      password: "hashed-password-placeholder",
    });

    await expect(
      cancelPendingMemberInvite(
        {
          chamberId: chamberAId,
          actorUserId: principalAId,
          actorRole: "PRINCIPAL",
          membershipId: activeInvited.membership.id,
        },
        { dbClient: app.db, withChamber },
      ),
    ).rejects.toThrow(/already activated/i);
  });

  it("persists custom role permissions on Chamber A without affecting Chamber B and logs audit event", async () => {
    const customClerkPerms = normalizeRolePermissions("CLERK", [
      ...DEFAULT_ROLE_PERMISSIONS.CLERK,
      "tenancy:write",
      "remittance:prepare",
      // Attempt to sneak a Principal-only permission — must be stripped
      "ledger:void",
    ]);

    const updated = await updateChamberRolePermissions(
      {
        chamberId: chamberAId,
        actorUserId: principalAId,
        actorRole: "PRINCIPAL",
        rolePermissions: {
          CLERK: customClerkPerms,
        },
      },
      { dbClient: app.db, withChamber },
    );

    expect(updated?.CLERK).toBeDefined();
    expect(hasPermission("CLERK", "tenancy:write", updated)).toBe(true);
    expect(hasPermission("CLERK", "remittance:prepare", updated)).toBe(true);
    expect(hasPermission("CLERK", "ledger:void", updated)).toBe(false);

    // Chamber B remains untouched (null overrides -> canonical defaults)
    const [chamberBRow] = await app.db
      .select({ rolePermissions: schema.chambers.rolePermissions })
      .from(schema.chambers)
      .where(eq(schema.chambers.id, chamberBId));
    expect(chamberBRow.rolePermissions).toBeNull();
    expect(hasPermission("CLERK", "tenancy:write", chamberBRow.rolePermissions)).toBe(
      false,
    );

    // Audit log records ROLE_PERMISSIONS_UPDATED
    const logs = await withChamber(chamberAId, (tx) =>
      tx
        .select()
        .from(schema.auditLogs)
        .where(
          and(
            eq(schema.auditLogs.chamberId, chamberAId),
            eq(schema.auditLogs.action, "ROLE_PERMISSIONS_UPDATED"),
          ),
        ),
    );
    expect(logs.length).toBeGreaterThanOrEqual(1);

    // Resetting all roles back to defaults stores null cleanly
    const reset = await updateChamberRolePermissions(
      {
        chamberId: chamberAId,
        actorUserId: principalAId,
        actorRole: "PRINCIPAL",
        rolePermissions: null,
      },
      { dbClient: app.db, withChamber },
    );
    expect(reset).toBeNull();
  });
});
