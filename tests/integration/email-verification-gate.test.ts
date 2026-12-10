import "dotenv/config";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { createDirectClient } from "@/db/direct";
import * as schema from "@/db/schema";

const TEST_APP_URL =
  "postgresql://deedly_app:deedly_app_test_pw@localhost:5433/deedly_test";

describe("Hard email verification gate (Better Auth + PostgreSQL)", () => {
  const app = createDirectClient(TEST_APP_URL);
  const unique = crypto.randomUUID().slice(0, 8);
  const testEmail = `verify-gate-${unique}@deedly.local`;
  const testPassword = "StrongPassword123!";
  let createdUserId: string | null = null;
  let capturedToken: string | null = null;
  let capturedUrl: string | null = null;

  const testAuth = betterAuth({
    appName: "Deedly",
    baseURL: "http://localhost:3000",
    secret: "test-secret-key-at-least-32-characters-long-for-verify-gate",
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
      requireEmailVerification: true,
      minPasswordLength: 8,
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: false,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ url, token }) => {
        capturedUrl = url;
        capturedToken = token;
      },
    },
    advanced: {
      database: {
        generateId: () => crypto.randomUUID(),
      },
    },
  });

  afterAll(async () => {
    if (createdUserId) {
      await app.db
        .delete(schema.sessions)
        .where(eq(schema.sessions.userId, createdUserId));
      await app.db
        .delete(schema.accounts)
        .where(eq(schema.accounts.userId, createdUserId));
      await app.db
        .delete(schema.users)
        .where(eq(schema.users.id, createdUserId));
    }
    await app.client.end();
  });

  it("blocks sign-in until the verification link is clicked, then allows sign-in", async () => {
    // 1. Sign up: creates unverified user, returns token: null, dispatches verification email
    const signUpRes = await testAuth.api.signUpEmail({
      body: {
        name: "Adaeze Gate Tester",
        email: testEmail,
        password: testPassword,
        callbackURL: "/verify-email?done=1",
      },
    });

    expect(signUpRes.token).toBeNull();
    expect(signUpRes.user.emailVerified).toBe(false);
    createdUserId = signUpRes.user.id;

    expect(capturedToken).toBeTruthy();
    expect(capturedUrl).toContain("callbackURL=%2Fverify-email%3Fdone%3D1");

    // 2. Attempting to sign in before verification fails with EMAIL_NOT_VERIFIED
    let signInErr: unknown = null;
    try {
      await testAuth.api.signInEmail({
        body: {
          email: testEmail,
          password: testPassword,
        },
      });
    } catch (err) {
      signInErr = err;
    }
    expect(signInErr).toBeTruthy();
    const errObj = signInErr as {
      statusCode?: number;
      body?: { code?: string };
      message?: string;
    };
    expect(errObj.statusCode).toBe(403);
    expect(errObj.body?.code || errObj.message).toMatch(/EMAIL_NOT_VERIFIED|Email not verified/i);

    // 3. Click verification link (verifyEmail)
    const verifyRes = await testAuth.api.verifyEmail({
      query: {
        token: capturedToken!,
      },
    });
    expect(verifyRes?.status).toBe(true);

    const [verifiedUser] = await app.db
      .select({ emailVerified: schema.users.emailVerified })
      .from(schema.users)
      .where(eq(schema.users.id, createdUserId));
    expect(verifiedUser.emailVerified).toBe(true);

    // 4. Sign-in now succeeds and returns a valid session token
    const signInRes = await testAuth.api.signInEmail({
      body: {
        email: testEmail,
        password: testPassword,
      },
    });
    expect(signInRes.token).toBeTruthy();
    expect(signInRes.user.emailVerified).toBe(true);
  });
});
