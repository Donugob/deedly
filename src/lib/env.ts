import { z } from "zod";

const serverEnvSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  DATABASE_DIRECT_URL: z.string().min(1).optional(),
  DATABASE_TEST_URL: z.string().min(1).optional(),
  BETTER_AUTH_SECRET: z
    .string()
    .min(32, "BETTER_AUTH_SECRET must be at least 32 characters"),
  BETTER_AUTH_URL: z.string().url().default("http://localhost:3000"),
  AUTH_TOTP_ISSUER: z.string().default("Deedly"),
  DEFAULT_TIMEZONE: z.string().default("Africa/Lagos"),
  SENDBYTE_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
  IMAGEKIT_PUBLIC_KEY: z.string().optional(),
  IMAGEKIT_PRIVATE_KEY: z.string().optional(),
  IMAGEKIT_URL_ENDPOINT: z.string().optional(),
  VAULT_MAX_UPLOAD_MB: z.coerce.number().int().positive().default(25),
  VAULT_SIGNED_URL_TTL_SECONDS: z.coerce.number().int().positive().default(90),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  NEXT_PUBLIC_APP_NAME: z.string().default("Deedly"),
  BACHS_API_KEY: z.string().optional(),
  BACHS_WEBHOOK_SECRET: z.string().optional(),
  SUPPORT_NOTIFY_EMAIL: z.string().optional(),
  CRON_SECRET: z.string().min(16).optional(),
  NEXT_PUBLIC_SUPPORT_URL: z.string().optional(),
  NEXT_PUBLIC_PAYSTACK_SUPPORT_URL: z.string().optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cachedEnv: ServerEnv | null = null;

export function getEnv(): ServerEnv {
  if (cachedEnv) return cachedEnv;
  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }
  cachedEnv = parsed.data;
  return cachedEnv;
}

export function getSupportUrl(): string | null {
  const url = (
    process.env.NEXT_PUBLIC_SUPPORT_URL ||
    process.env.NEXT_PUBLIC_PAYSTACK_SUPPORT_URL
  )?.trim();
  if (!url || url.includes("REPLACE_WITH")) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function isBachsConfigured(): boolean {
  const key = process.env.BACHS_API_KEY?.trim();
  return Boolean(key && !key.includes("REPLACE_WITH"));
}

export function isSupportEnabled(): boolean {
  return isBachsConfigured() || Boolean(getSupportUrl());
}
