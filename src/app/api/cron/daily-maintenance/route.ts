import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import {
  runDailyExpirySweep,
  runDatabaseHeartbeat,
} from "@/modules/notifications/sweep";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

function extractBearerToken(authHeader: string | null): string | null {
  if (!authHeader) return null;
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  const token = match?.[1]?.trim();
  return token && token.length > 0 ? token : null;
}

function constantTimeSecretEqual(expected: string, candidate: string): boolean {
  const a = createHash("sha256").update(expected, "utf8").digest();
  const b = createHash("sha256").update(candidate, "utf8").digest();
  return timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || secret.length < 16 || secret.includes("REPLACE_WITH")) {
    return NextResponse.json(
      { ok: false, error: "CRON_SECRET is not configured." },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  const token = extractBearerToken(req.headers.get("authorization"));
  if (!token || !constantTimeSecretEqual(secret, token)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized." },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const heartbeat = await runDatabaseHeartbeat();
    const summary = await runDailyExpirySweep();

    return NextResponse.json(
      {
        ok: true,
        job: "daily-maintenance",
        heartbeatOk: heartbeat.ok,
        dbTime: heartbeat.dbTime,
        ...summary,
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (err) {
    console.error(
      "[Deedly] Cron daily-maintenance failed:",
      err instanceof Error ? err.message : String(err),
    );
    return NextResponse.json(
      { ok: false, error: "Daily maintenance execution failed." },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
