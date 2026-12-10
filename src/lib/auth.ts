import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins/two-factor";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { sendEmail } from "@/lib/email";
import {
  renderEmailVerificationEmail,
  renderPasswordResetEmail,
} from "@/lib/email-templates";

function resolveBaseUrl(): string {
  const isVercel = Boolean(process.env.VERCEL);

  const configured = process.env.BETTER_AUTH_URL?.trim();
  if (configured && !(isVercel && configured.includes("localhost"))) {
    return configured.replace(/\/$/, "");
  }
  const publicUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (publicUrl && !(isVercel && publicUrl.includes("localhost"))) {
    return publicUrl.replace(/\/$/, "");
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.replace(/^https?:\/\//, "").replace(/\/$/, "")}`;
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL.replace(/^https?:\/\//, "").replace(/\/$/, "")}`;
  }
  return "http://localhost:3000";
}

function resolveTrustedOrigins(baseURL: string): string[] {
  const raw = [
    baseURL,
    process.env.NEXT_PUBLIC_APP_URL?.trim(),
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : undefined,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
  ].filter((v): v is string => Boolean(v));

  const normalized: string[] = [];
  for (const candidate of raw) {
    try {
      normalized.push(new URL(candidate).origin);
    } catch {
      normalized.push(candidate.replace(/\/+$/, ""));
    }
  }
  return Array.from(new Set(normalized));
}

const baseURL = resolveBaseUrl();

export const auth = betterAuth({
  appName: "Deedly",
  baseURL,
  trustedOrigins: resolveTrustedOrigins(baseURL),
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.users,
      session: schema.sessions,
      account: schema.accounts,
      verification: schema.verifications,
      twoFactor: schema.twoFactors,
      rateLimit: schema.rateLimit,
    },
  }),
  user: {
    fields: {
      name: "fullName",
    },
    additionalFields: {
      scnNumber: {
        type: "string",
        required: false,
      },
      isActive: {
        type: "boolean",
        required: false,
        defaultValue: true,
        input: false,
      },
    },
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 8,
    resetPasswordTokenExpiresIn: 60 * 60, // 1 hour
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      const rendered = renderPasswordResetEmail({
        recipientName: user.name || "Counsel",
        resetUrl: url,
        expiresMinutes: 60,
      });
      await sendEmail({
        to: user.email,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        tags: ["password-reset"],
      });
    },
    onPasswordReset: async ({ user }) => {
      await db
        .update(schema.users)
        .set({ emailVerified: true, updatedAt: new Date() })
        .where(eq(schema.users.id, user.id));
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: false,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }, request) => {
      const isExplicitResend = Boolean(
        request?.url?.includes("send-verification-email"),
      );
      try {
        const rendered = renderEmailVerificationEmail({
          recipientName: user.name || "Counsel",
          verifyUrl: url,
        });
        const res = await sendEmail({
          to: user.email,
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
          tags: ["email-verification"],
        });
        if (!res.sent) {
          console.warn(
            "[Deedly] Verification email skipped:",
            res.skippedReason,
          );
          if (isExplicitResend) {
            throw new Error(
              res.skippedReason || "Email delivery is not configured yet.",
            );
          }
        }
      } catch (err) {
        console.error("[Deedly] Failed to send verification email:", err);
        if (isExplicitResend) {
          throw err;
        }
      }
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 days
    updateAge: 60 * 60 * 24, // 1 day
    cookieCache: {
      enabled: true,
      maxAge: 60 * 5,
    },
  },
  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 60,
    customRules: {
      "/sign-in/email": { window: 60, max: 10 },
      "/sign-up/email": { window: 300, max: 5 },
      "/request-password-reset": { window: 300, max: 5 },
      "/reset-password": { window: 300, max: 10 },
      "/send-verification-email": { window: 300, max: 5 },
      "/two-factor/*": { window: 300, max: 10 },
    },
  },
  advanced: {
    database: {
      generateId: () => crypto.randomUUID(),
    },
  },
  plugins: [
    twoFactor({
      issuer: process.env.AUTH_TOTP_ISSUER || "Deedly",
    }),
    nextCookies(),
  ],
});

export type AuthSession = typeof auth.$Infer.Session;
