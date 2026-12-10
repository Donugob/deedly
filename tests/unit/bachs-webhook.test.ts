import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/webhooks/bachs/route";
import { verifyBachsWebhookSignature } from "@/lib/bachs-webhook";

function signBachs(secret: string, timestamp: number, rawBody: string): string {
  return createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`, "utf8")
    .digest("hex");
}

describe("Bachs webhook signature verification", () => {
  const secret = "whsec_test_secret_12345";
  const body = JSON.stringify({ id: "evt_1", type: "checkout.completed" });
  const now = 1_796_880_000;

  it("verifies X-Bachs-Signature-V2 including multi-secret rotation headers", () => {
    const validSig = signBachs(secret, now, body);
    const oldSig = signBachs("whsec_old_rotated_secret", now, body);

    expect(
      verifyBachsWebhookSignature({
        rawBody: body,
        secret,
        signatureV2Header: `t=${now},v1=${oldSig},v1=${validSig}`,
        nowSeconds: now + 30,
      }),
    ).toBe(true);
  });

  it("verifies V1 X-Bachs-Signature + X-Bachs-Timestamp fallback", () => {
    const validSig = signBachs(secret, now, body);
    expect(
      verifyBachsWebhookSignature({
        rawBody: body,
        secret,
        signatureV1Header: validSig,
        timestampHeader: String(now),
        nowSeconds: now + 10,
      }),
    ).toBe(true);
  });

  it("rejects tampered bodies, wrong secrets, and stale replay timestamps", () => {
    const validSig = signBachs(secret, now, body);

    expect(
      verifyBachsWebhookSignature({
        rawBody: `${body} `,
        secret,
        signatureV2Header: `t=${now},v1=${validSig}`,
        nowSeconds: now,
      }),
    ).toBe(false);

    expect(
      verifyBachsWebhookSignature({
        rawBody: body,
        secret: "wrong_secret",
        signatureV2Header: `t=${now},v1=${validSig}`,
        nowSeconds: now,
      }),
    ).toBe(false);

    expect(
      verifyBachsWebhookSignature({
        rawBody: body,
        secret,
        signatureV2Header: `t=${now - 600},v1=${signBachs(secret, now - 600, body)}`,
        nowSeconds: now,
      }),
    ).toBe(false);
  });
});

describe("POST /api/webhooks/bachs", () => {
  const originalEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    process.env = { ...originalEnv };
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("rejects invalid webhook signatures with 400", async () => {
    process.env.BACHS_WEBHOOK_SECRET = "whsec_live_123";
    const req = new Request("https://www.deedly.com.ng/api/webhooks/bachs", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Bachs-Signature-V2": "t=1796880000,v1=deadbeef",
      },
      body: JSON.stringify({ id: "evt_bad", type: "checkout.completed" }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it("emails supporter thank-you note and optional owner alert with idempotency keys on paid checkout.completed", async () => {
    const secret = "whsec_live_support_test";
    process.env.BACHS_WEBHOOK_SECRET = secret;
    process.env.SENDBYTE_API_KEY = "sk_test_sendbyte";
    process.env.EMAIL_FROM = "Deedly <notifications@trydeedly.xyz>";
    process.env.NEXT_PUBLIC_APP_URL = "https://trydeedly.xyz";
    process.env.SUPPORT_NOTIFY_EMAIL = "ugo@trydeedly.xyz";

    const fetchSpy = vi.fn().mockImplementation(async () =>
      new Response(JSON.stringify({ id: "em_ok", status: "queued" }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      }),
    );
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const payload = JSON.stringify({
      id: "evt_support_42",
      type: "checkout.completed",
      data: {
        checkout_id: "chk_12345",
        status: "completed",
        payment_status: "paid",
        amount: "15000.00",
        currency: "NGN",
        customer_details: {
          email: "principal@okaforchambers.ng",
          name: "Barr. Ngozi Okafor",
        },
        metadata: {
          source: "deedly_support",
          chamber: "Okafor & Partners",
          note: "This saved our team hours!",
        },
      },
    });

    const ts = Math.floor(Date.now() / 1000);
    const sig = signBachs(secret, ts, payload);

    const req = new Request("https://trydeedly.xyz/api/webhooks/bachs", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Bachs-Signature-V2": `t=${ts},v1=${sig}`,
      },
      body: payload,
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toEqual({
      ok: true,
      processed: true,
      thankYouAttempted: true,
      ownerNotified: true,
    });

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    const sentBodies = fetchSpy.mock.calls.map((c) =>
      JSON.parse((c[1] as RequestInit).body as string),
    );

    const thankYouCall = sentBodies.find((b) =>
      b.to.includes("principal@okaforchambers.ng"),
    );
    expect(thankYouCall).toBeDefined();
    expect(thankYouCall.subject).toBe("Thank you for supporting Deedly");
    expect(thankYouCall.idempotency_key).toBe("bachs-thank-you-evt_support_42");
    expect(thankYouCall.html).toContain("₦15,000");
    expect(thankYouCall.html).toContain("Okafor &amp; Partners");
    expect(thankYouCall.html).toContain("This saved our team hours!");
    expect(thankYouCall.reply_to).toBe("ugo@trydeedly.xyz");

    const ownerCall = sentBodies.find((b) => b.to.includes("ugo@trydeedly.xyz"));
    expect(ownerCall).toBeDefined();
    expect(ownerCall.subject).toContain("₦15,000");
    expect(ownerCall.idempotency_key).toBe("bachs-owner-notify-evt_support_42");
  });

  it("ignores non-Deedly or unpaid checkouts without sending any email", async () => {
    const secret = "whsec_live_support_test";
    process.env.BACHS_WEBHOOK_SECRET = secret;
    process.env.SENDBYTE_API_KEY = "sk_test_sendbyte";

    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const payload = JSON.stringify({
      id: "evt_other_99",
      type: "checkout.completed",
      data: {
        checkout_id: "chk_other",
        payment_status: "paid",
        amount: "5000.00",
        currency: "NGN",
        customer_details: { email: "someone@example.com" },
        metadata: { source: "other_app" },
      },
    });
    const ts = Math.floor(Date.now() / 1000);
    const sig = signBachs(secret, ts, payload);

    const res = await POST(
      new Request("https://trydeedly.xyz/api/webhooks/bachs", {
        method: "POST",
        headers: { "X-Bachs-Signature-V2": `t=${ts},v1=${sig}` },
        body: payload,
      }),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, ignored: true });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
