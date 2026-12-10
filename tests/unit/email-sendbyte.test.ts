import { afterEach, describe, expect, it, vi } from "vitest";
import { SendByteApiError, sendEmail } from "@/lib/email";

describe("SendByte email transport (POST https://api.sendbyte.africa/v1/emails)", () => {
  const originalEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    process.env = { ...originalEnv };
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("skips gracefully when SENDBYTE_API_KEY is missing or a placeholder", async () => {
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    delete process.env.SENDBYTE_API_KEY;
    const resMissing = await sendEmail({
      to: "principal@chamber.ng",
      subject: "Test",
      html: "<p>Hello</p>",
      text: "Hello",
    });
    expect(resMissing).toEqual({
      sent: false,
      skippedReason: "SENDBYTE_API_KEY is not configured.",
    });

    process.env.SENDBYTE_API_KEY = "sk_live_REPLACE_WITH_SENDBYTE_API_KEY";
    const resPlaceholder = await sendEmail({
      to: "principal@chamber.ng",
      subject: "Test",
      html: "<p>Hello</p>",
      text: "Hello",
    });
    expect(resPlaceholder.sent).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("sends JSON payload with Bearer auth, reply_to, base64 PDF attachments, idempotency_key, and tags", async () => {
    process.env.SENDBYTE_API_KEY = "sk_test_1234567890";
    process.env.EMAIL_FROM = "Deedly <notifications@trydeedly.xyz>";

    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: "em_01j9abc",
          status: "queued",
          sandbox: true,
        }),
        {
          status: 201,
          headers: { "Content-Type": "application/json" },
        },
      ),
    );
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const pdfBytes = Buffer.from("%PDF-1.4 sample receipt", "utf8");
    const result = await sendEmail({
      to: "tenant@example.com",
      replyTo: "counsel@chamber.ng",
      subject: "Official Rent Receipt RCP-2026-0001",
      html: "<p>Receipt attached.</p>",
      text: "Receipt attached.",
      idempotencyKey: "receipt-2026-0001",
      tags: ["receipt"],
      attachments: [
        {
          filename: "RCP-2026-0001.pdf",
          content: pdfBytes,
        },
      ],
    });

    expect(result).toEqual({ sent: true, id: "em_01j9abc" });
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.sendbyte.africa/v1/emails");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({
      Authorization: "Bearer sk_test_1234567890",
      "Content-Type": "application/json",
    });

    const body = JSON.parse(init.body as string);
    expect(body).toEqual({
      from: "Deedly <notifications@trydeedly.xyz>",
      to: ["tenant@example.com"],
      subject: "Official Rent Receipt RCP-2026-0001",
      html: "<p>Receipt attached.</p>",
      text: "Receipt attached.",
      reply_to: "counsel@chamber.ng",
      idempotency_key: "receipt-2026-0001",
      tags: ["receipt"],
      attachments: [
        {
          filename: "RCP-2026-0001.pdf",
          content: pdfBytes.toString("base64"),
          content_type: "application/pdf",
        },
      ],
    });
  });

  it("handles 200 OK idempotent replay responses cleanly", async () => {
    process.env.SENDBYTE_API_KEY = "sk_live_abc";
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: "em_replay_1", status: "sent" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    ) as unknown as typeof fetch;

    const result = await sendEmail({
      to: ["p1@chamber.ng", "p2@chamber.ng"],
      subject: "Alert",
      html: "<p>Alert</p>",
      text: "Alert",
      idempotencyKey: "daily-sweep-123",
    });

    expect(result).toEqual({ sent: true, id: "em_replay_1" });
  });

  it("throws typed SendByteApiError with code, status, docsUrl, and requestId on API errors", async () => {
    process.env.SENDBYTE_API_KEY = "sk_live_abc";
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: "domain_not_verified",
            message: "The sending domain has not been verified.",
            docs_url: "https://docs.sendbyte.africa/errors/domain_not_verified",
          },
        }),
        {
          status: 403,
          headers: {
            "Content-Type": "application/json",
            "x-request-id": "req_01jxyz",
          },
        },
      ),
    ) as unknown as typeof fetch;

    await expect(
      sendEmail({
        to: "principal@chamber.ng",
        subject: "Test",
        html: "<p>Hi</p>",
        text: "Hi",
      }),
    ).rejects.toSatisfy((err: unknown) => {
      expect(err).toBeInstanceOf(SendByteApiError);
      const sbErr = err as SendByteApiError;
      expect(sbErr.code).toBe("domain_not_verified");
      expect(sbErr.status).toBe(403);
      expect(sbErr.docsUrl).toBe(
        "https://docs.sendbyte.africa/errors/domain_not_verified",
      );
      expect(sbErr.requestId).toBe("req_01jxyz");
      expect(sbErr.message).toContain("domain_not_verified");
      expect(sbErr.message).toContain("req_01jxyz");
      return true;
    });
  });
});
