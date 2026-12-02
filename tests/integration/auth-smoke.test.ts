import "dotenv/config";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { twoFactor } from "better-auth/plugins/two-factor";
import { afterAll, describe, expect, it } from "vitest";
import { createDirectClient } from "@/db/direct";
import * as schema from "@/db/schema";

const TEST_APP_URL =
  "postgresql://deedly_app:deedly_app_test_pw@localhost:5433/deedly_test";

describe("Better Auth 1.7.29 Drizzle schema & startup smoke test", () => {
  const app = createDirectClient(TEST_APP_URL);

  const testAuth = betterAuth({
    appName: "Deedly",
    baseURL: "http://localhost:3000",
    secret: "test-secret-key-at-least-32-characters-long-for-smoke-test",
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
      fields: {
        name: "fullName",
      },
      additionalFields: {
        scnNumber: { type: "string", required: false },
        isActive: { type: "boolean", required: false, defaultValue: true },
      },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
    },
    advanced: {
      database: {
        generateId: () => crypto.randomUUID(),
      },
    },
    plugins: [twoFactor({ issuer: "Deedly" })],
  });

  afterAll(async () => {
    await app.client.end();
  });

  it("passes Better Auth Drizzle schema validation on GET /api/auth/ok", async () => {
    const res = await testAuth.handler(
      new Request("http://localhost:3000/api/auth/ok"),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok?: boolean };
    expect(body.ok).toBe(true);
  });

  it("registers a user with UUID primary key and returns a valid session", async () => {
    const email = `smoke-${crypto.randomUUID().slice(0, 8)}@deedly.local`;
    const res = await testAuth.api.signUpEmail({
      body: {
        name: "Smoke Test Counsel",
        email,
        password: "StrongPassword123!",
      },
    });

    expect(res.user.email).toBe(email);
    expect(res.user.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
  });
});
