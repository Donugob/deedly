import { sql } from "drizzle-orm";
import { db } from "@/db";

export interface RateLimitOptions {
  key: string;
  windowSeconds: number;
  max: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Atomic, PostgreSQL-backed fixed-window rate limiter shared across all
 * serverless instances. Uses the `rate_limit` table so state persists across
 * Vercel cold starts and concurrent lambdas.
 */
export async function checkRateLimit(
  options: RateLimitOptions,
): Promise<RateLimitResult> {
  const nowMs = Date.now();
  const windowMs = Math.max(1, options.windowSeconds) * 1000;

  const rows = await db.execute<{ count: number; last_request: string | number }>(sql`
    INSERT INTO rate_limit (id, key, count, last_request)
    VALUES (gen_random_uuid(), ${options.key}, 1, ${nowMs})
    ON CONFLICT (key) DO UPDATE SET
      count = CASE
        WHEN (${nowMs} - rate_limit.last_request) >= ${windowMs} THEN 1
        ELSE rate_limit.count + 1
      END,
      last_request = CASE
        WHEN (${nowMs} - rate_limit.last_request) >= ${windowMs} THEN ${nowMs}
        ELSE rate_limit.last_request
      END
    RETURNING count, last_request
  `);

  const row = rows[0];
  const count = Number(row?.count ?? 1);
  const windowStart = Number(row?.last_request ?? nowMs);
  const allowed = count <= options.max;
  const remaining = Math.max(0, options.max - count);
  const retryAfterSeconds = allowed
    ? 0
    : Math.max(1, Math.ceil((windowStart + windowMs - nowMs) / 1000));

  return { allowed, remaining, retryAfterSeconds };
}

/**
 * Extracts a trusted client IP address from Vercel/reverse-proxy headers,
 * avoiding client-spoofable leftmost X-Forwarded-For entries.
 */
export function extractTrustedClientIp(req: Request): string {
  const vercelIp = req.headers
    .get("x-vercel-forwarded-for")
    ?.split(",")[0]
    ?.trim();
  if (vercelIp) return vercelIp;

  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length > 0) {
      return parts[parts.length - 1];
    }
  }

  return "unknown";
}
