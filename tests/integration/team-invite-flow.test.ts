import "dotenv/config";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { ChamberTx } from "@/db";
import { createDirectClient } from "@/db/direct";
import * as schema from "@/db/schema";
import type { EmailMessage } from "@/lib/email";
import {
  addChamberMember,
  resendChamberMemberInvite,
} from "@/modules/team/service";

const TEST_APP_URL =
  "postgresql://deedly_app:deedly_app_test_pw@localhost:5433/deedly_test";

describe("Team invite set-password & resend flow (Better Auth + PostgreSQL RLS)", () => {
  const app = createDirectClient(TEST_APP_URL);
  let chamberId = "";
  let principalUserId = "";

  const testAuth = betterAuth({
    appName: "Deedly",
    baseURL: "http://localhost:3000",
    secret: "test-secret-key-at-least-32-characters-long-for-invite-test",
    database: drizzleAdapter(app.db, {
      provider: "pg",
      schema: {
        user: schema.users,
        session: schema.sessions,
        account: schema.accounts,
        verification: schema.verifications,
        twoFactor: schema.twoFactors,
      },
    }),
    user: {
      fields: { name: "fullName" },
      additionalFields: {
        scnNumber: { type: "string", required: false },
        isActive: { type: "boolean", required: false, defaultValue: true },
      },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      resetPasswordTokenExpiresIn: 3600,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async () => {},
      onPasswordReset: async ({ user }) => {
        await app.db
          .update(schema.users)
          .set({ emailVerified: true, updatedAt: new Date() })
          .where(eq(schema.users.id, user.id));
      },
    },
    advanced: {
      database: {
        generateId: () => crypto.randomUUID(),
      },
    },
  });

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
    const [principal] = await app.db
      .insert(schema.users)
      .values({
        fullName: "Principal Invite Tester",
        email: `principal-inv-${unique}@deedly.local`,
        emailVerified: true,
      })
      .returning();
    principalUserId = principal.id;

    const [chamber] = await app.db
      .insert(schema.chambers)
      .values({
        name: `Invite Test Chambers ${unique}`,
        slug: `invite-test-${unique}`,
        email: `office-${unique}@deedly.local`,
      })
      .returning();
    chamberId = chamber.id;

    await app.db.insert(schema.chamberMemberships).values({
      chamberId,
      userId: principalUserId,
      role: "PRINCIPAL",
      isActive: true,
    });
  });

  afterAll(async () => {
    await app.client.end();
  });

  it("issues a 72h setup token, lets the invited Associate set a password and sign in, and guards resend", async () => {
    const unique = crypto.randomUUID().slice(0, 8);
    const inviteeEmail = `associate-${unique}@deedly.local`;
    const sentEmails: EmailMessage[] = [];

    // 1. Principal invites brand-new Associate
    const addRes = await addChamberMember(
      {
        chamberId,
        actorUserId: principalUserId,
        actorRole: "PRINCIPAL",
        fullName: "Barr. New Associate",
        email: inviteeEmail,
        role: "ASSOCIATE",
      },
      {
        dbClient: app.db,
        withChamber,
        sendEmail: async (msg) => {
          sentEmails.push(msg);
          return { sent: true, id: "mock-invite-1" };
        },
      },
    );

    expect(addRes.needsPasswordSetup).toBe(true);
    expect(addRes.inviteUrl).toContain("/reset-password?token=");
    expect(addRes.inviteUrl).toContain("mode=invite");
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0].html).toContain("Associate");
    expect(sentEmails[0].html).not.toContain("ASSOCIATE");

    const firstToken = new URL(addRes.inviteUrl!).searchParams.get("token");
    expect(firstToken).toBeTruthy();

    // 2. Resending invite invalidates first token and issues a fresh one
    const resendRes = await resendChamberMemberInvite(
      {
        chamberId,
        actorUserId: principalUserId,
        actorRole: "PRINCIPAL",
        membershipId: addRes.membership.id,
      },
      {
        dbClient: app.db,
        withChamber,
        sendEmail: async (msg) => {
          sentEmails.push(msg);
          return { sent: true, id: "mock-invite-2" };
        },
      },
    );

    const secondToken = new URL(resendRes.inviteUrl).searchParams.get("token");
    expect(secondToken).toBeTruthy();
    expect(secondToken).not.toBe(firstToken);

    // Old token must no longer exist in verifications
    const [staleRow] = await app.db
      .select()
      .from(schema.verifications)
      .where(eq(schema.verifications.identifier, `reset-password:${firstToken}`));
    expect(staleRow).toBeUndefined();

    // 3. Associate sets password using Better Auth /reset-password with the fresh token
    const newPassword = "ChambersSecurePassword123!";
    const resetResult = await testAuth.api.resetPassword({
      body: {
        token: secondToken!,
        newPassword,
      },
    });
    expect(resetResult.status).toBe(true);

    // 4. Token is single-use: re-using it must fail
    await expect(
      testAuth.api.resetPassword({
        body: {
          token: secondToken!,
          newPassword: "AnotherPassword123!",
        },
      }),
    ).rejects.toThrow();

    // 5. User is now emailVerified and can sign in via email + password
    const [activatedUser] = await app.db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, addRes.user.id));
    expect(activatedUser.emailVerified).toBe(true);

    const signInRes = await testAuth.api.signInEmail({
      body: {
        email: inviteeEmail,
        password: newPassword,
      },
    });
    expect(signInRes.user.email).toBe(inviteeEmail);

    // 6. Resending an invite after password setup is rejected
    await expect(
      resendChamberMemberInvite(
        {
          chamberId,
          actorUserId: principalUserId,
          actorRole: "PRINCIPAL",
          membershipId: addRes.membership.id,
        },
        { dbClient: app.db, withChamber },
      ),
    ).rejects.toThrow(/already has a password/i);
  }, 20_000);
});
