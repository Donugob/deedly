import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createBachsSupportCheckoutSession,
  SUPPORT_CURRENCIES,
  validateSupportAmount,
} from "@/lib/bachs";
import { resolveAppUrl } from "@/lib/email";
import { getSupportUrl } from "@/lib/env";
import { checkRateLimit, extractTrustedClientIp } from "@/lib/rate-limit";
import { getChamberContext } from "@/lib/session";

const requestSchema = z.object({
  currency: z.enum(SUPPORT_CURRENCIES).default("NGN"),
  amount: z.coerce.number(),
  note: z.string().trim().max(160, "Note is too long.").optional().or(z.literal("")),
  returnTo: z.enum(["dashboard", "landing"]).default("dashboard"),
});

export async function POST(req: Request) {
  const clientIp = extractTrustedClientIp(req);
  const rl = await checkRateLimit({
    key: `support-checkout:${clientIp}`,
    windowSeconds: 60,
    max: 8,
  });

  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many checkout attempts. Please wait a minute and try again." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload." },
      { status: 400 },
    );
  }

  const parsed = requestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid support amount.",
      },
      { status: 400 },
    );
  }

  const { currency, amount, note, returnTo } = parsed.data;
  const amountCheck = validateSupportAmount(currency, amount);
  if (!amountCheck.ok) {
    return NextResponse.json(
      { ok: false, error: amountCheck.error },
      { status: 400 },
    );
  }

  const apiKey = process.env.BACHS_API_KEY?.trim();
  if (!apiKey || apiKey.includes("REPLACE_WITH")) {
    const fallbackUrl = getSupportUrl();
    if (fallbackUrl) {
      return NextResponse.json({ ok: true, checkoutUrl: fallbackUrl });
    }
    return NextResponse.json(
      {
        ok: false,
        error: "Support checkout is not configured yet. Please check back shortly.",
      },
      { status: 503 },
    );
  }

  // Optional supporter & chamber metadata if the supporter is currently signed in
  let chamberName: string | undefined;
  let supporterEmail: string | undefined;
  let supporterName: string | undefined;
  try {
    const ctx = await getChamberContext();
    if (ctx?.chamber?.name) {
      chamberName = ctx.chamber.name;
    }
    if (ctx?.user?.email) {
      supporterEmail = ctx.user.email;
    }
    if (ctx?.user?.name) {
      supporterName = ctx.user.name;
    }
  } catch {
    // Public landing-page supporter — no session required
  }

  const appUrl = resolveAppUrl();
  const successUrl = `${appUrl}/support/thank-you?amount=${encodeURIComponent(amountCheck.formatted)}&currency=${currency}`;
  const cancelUrl = `${appUrl}${returnTo === "landing" ? "/" : "/dashboard"}`;

  try {
    const session = await createBachsSupportCheckoutSession({
      apiKey,
      amount,
      currency,
      successUrl,
      cancelUrl,
      note: note || undefined,
      chamberName,
      supporterEmail,
      supporterName,
    });

    return NextResponse.json({
      ok: true,
      checkoutUrl: session.checkoutUrl,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Unable to start checkout right now. Please try again.",
      },
      { status: 502 },
    );
  }
}
