import { NextResponse } from "next/server";
import { z } from "zod";
import {
  formatSupportDisplayAmount,
  SUPPORT_CURRENCIES,
  type SupportCurrency,
} from "@/lib/bachs";
import { verifyBachsWebhookSignature } from "@/lib/bachs-webhook";
import { resolveAppUrl, sendEmail } from "@/lib/email";
import {
  renderSupportOwnerNotificationEmail,
  renderSupportThankYouEmail,
} from "@/lib/email-templates";

const emailCheck = z.string().email();

interface BachsCheckoutCompletedPayload {
  id?: string;
  type?: string;
  data?: {
    checkout_id?: string;
    id?: string;
    status?: string;
    payment_status?: string;
    amount?: string | number;
    currency?: string | null;
    customer?: {
      email?: string | null;
      name?: string | null;
    } | null;
    customer_details?: {
      email?: string | null;
      name?: string | null;
    } | null;
    metadata?: Record<string, unknown> | null;
  };
}

function readMetaString(
  metadata: Record<string, unknown> | null | undefined,
  key: string,
): string | null {
  const val = metadata?.[key];
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : null;
}

function formatWebhookAmount(
  rawAmount: string | number | undefined,
  rawCurrency: string | null | undefined,
): string {
  const numeric =
    typeof rawAmount === "number"
      ? rawAmount
      : typeof rawAmount === "string"
        ? Number.parseFloat(rawAmount)
        : Number.NaN;
  const currency = (rawCurrency ?? "NGN").toUpperCase();

  if (
    Number.isFinite(numeric) &&
    numeric > 0 &&
    (SUPPORT_CURRENCIES as readonly string[]).includes(currency)
  ) {
    return formatSupportDisplayAmount(numeric, currency as SupportCurrency);
  }
  if (Number.isFinite(numeric) && numeric > 0) {
    return `${currency} ${numeric.toFixed(2)}`;
  }
  return "your generous support";
}

export async function POST(req: Request) {
  const webhookSecret = process.env.BACHS_WEBHOOK_SECRET?.trim();
  if (!webhookSecret || webhookSecret.includes("REPLACE_WITH")) {
    return NextResponse.json(
      { ok: false, error: "Bachs webhook secret is not configured." },
      { status: 503 },
    );
  }

  const rawBody = await req.text();
  const isValid = verifyBachsWebhookSignature({
    rawBody,
    secret: webhookSecret,
    signatureV2Header: req.headers.get("x-bachs-signature-v2"),
    signatureV1Header: req.headers.get("x-bachs-signature"),
    timestampHeader: req.headers.get("x-bachs-timestamp"),
  });

  if (!isValid) {
    return NextResponse.json(
      { ok: false, error: "Invalid webhook signature." },
      { status: 400 },
    );
  }

  let event: BachsCheckoutCompletedPayload;
  try {
    event = JSON.parse(rawBody) as BachsCheckoutCompletedPayload;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Malformed webhook JSON." },
      { status: 400 },
    );
  }

  // Acknowledge non-target events cleanly so Bachs never retries them
  if (event.type !== "checkout.completed") {
    return NextResponse.json({ ok: true, ignored: true });
  }

  const data = event.data;
  if (!data) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  // Only thank actual paid Deedly support checkouts
  const source = readMetaString(data.metadata, "source");
  if (source !== "deedly_support") {
    return NextResponse.json({ ok: true, ignored: true });
  }
  if (data.payment_status && data.payment_status !== "paid") {
    return NextResponse.json({ ok: true, ignored: true });
  }

  const eventId = event.id?.trim() || data.checkout_id || data.id || "";
  const amountFormatted = formatWebhookAmount(data.amount, data.currency);
  const chamberName = readMetaString(data.metadata, "chamber");
  const note = readMetaString(data.metadata, "note");

  const supporterName =
    data.customer_details?.name?.trim() ||
    data.customer?.name?.trim() ||
    readMetaString(data.metadata, "supporter_name");

  const rawSupporterEmail =
    data.customer_details?.email?.trim() ||
    data.customer?.email?.trim() ||
    readMetaString(data.metadata, "supporter_email");

  const supporterEmailParsed = rawSupporterEmail
    ? emailCheck.safeParse(rawSupporterEmail)
    : null;
  const supporterEmail = supporterEmailParsed?.success
    ? supporterEmailParsed.data
    : null;

  const ownerEmailRaw = process.env.SUPPORT_NOTIFY_EMAIL?.trim();
  const ownerEmailParsed = ownerEmailRaw
    ? emailCheck.safeParse(ownerEmailRaw)
    : null;
  const ownerEmail = ownerEmailParsed?.success ? ownerEmailParsed.data : null;

  const appUrl = resolveAppUrl();
  const tasks: Promise<unknown>[] = [];

  if (supporterEmail) {
    const thankYou = renderSupportThankYouEmail({
      supporterName,
      amountFormatted,
      chamberName,
      note,
      appUrl,
    });

    tasks.push(
      sendEmail({
        to: supporterEmail,
        ...(ownerEmail ? { replyTo: ownerEmail } : {}),
        subject: thankYou.subject,
        html: thankYou.html,
        text: thankYou.text,
        tags: ["support-thank-you"],
        ...(eventId ? { idempotencyKey: `bachs-thank-you-${eventId}` } : {}),
      }).catch((err) => {
        console.error(
          "[Deedly] Support thank-you email failed:",
          err instanceof Error ? err.message : String(err),
        );
      }),
    );
  }

  if (ownerEmail) {
    const notify = renderSupportOwnerNotificationEmail({
      amountFormatted,
      supporterName,
      supporterEmail,
      chamberName,
      note,
      checkoutId: data.checkout_id ?? data.id ?? null,
    });

    tasks.push(
      sendEmail({
        to: ownerEmail,
        ...(supporterEmail ? { replyTo: supporterEmail } : {}),
        subject: notify.subject,
        html: notify.html,
        text: notify.text,
        tags: ["support-received"],
        ...(eventId ? { idempotencyKey: `bachs-owner-notify-${eventId}` } : {}),
      }).catch((err) => {
        console.error(
          "[Deedly] Support owner notification email failed:",
          err instanceof Error ? err.message : String(err),
        );
      }),
    );
  }

  await Promise.all(tasks);

  return NextResponse.json({
    ok: true,
    processed: true,
    thankYouAttempted: Boolean(supporterEmail),
    ownerNotified: Boolean(ownerEmail),
  });
}
