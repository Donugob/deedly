import { createHmac, timingSafeEqual } from "node:crypto";

const DEFAULT_TOLERANCE_SECONDS = 300;

function constantTimeHexEqual(expectedHex: string, candidateHex: string): boolean {
  const expected = expectedHex.trim().toLowerCase();
  const candidate = candidateHex.trim().toLowerCase();
  if (!expected || expected.length !== candidate.length) {
    return false;
  }
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(candidate, "utf8");
  if (a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
}

/**
 * Verifies a Bachs webhook delivery using HMAC-SHA256 over `"{timestamp}.{rawBody}"`.
 *
 * Prefers `X-Bachs-Signature-V2` (`t={timestamp},v1={sig1},v1={sig2}` — supports
 * zero-downtime secret rotation by accepting if any `v1=` signature matches), and
 * falls back to `X-Bachs-Signature` + `X-Bachs-Timestamp`.
 */
export function verifyBachsWebhookSignature(input: {
  rawBody: string;
  secret: string;
  signatureV2Header?: string | null;
  signatureV1Header?: string | null;
  timestampHeader?: string | null;
  toleranceSeconds?: number;
  nowSeconds?: number;
}): boolean {
  const secret = input.secret.trim();
  if (!secret) return false;

  const tolerance = input.toleranceSeconds ?? DEFAULT_TOLERANCE_SECONDS;
  const nowSeconds = input.nowSeconds ?? Math.floor(Date.now() / 1000);

  // 1. Prefer V2 header: "t=1700000000,v1=abcd...,v1=efgh..."
  const v2 = input.signatureV2Header?.trim();
  if (v2) {
    let timestampStr: string | null = null;
    const v1Signatures: string[] = [];

    for (const segment of v2.split(",")) {
      const idx = segment.indexOf("=");
      if (idx <= 0) continue;
      const key = segment.slice(0, idx).trim();
      const value = segment.slice(idx + 1).trim();
      if (key === "t" && !timestampStr) {
        timestampStr = value;
      } else if (key === "v1" && value) {
        v1Signatures.push(value);
      }
    }

    if (!timestampStr || v1Signatures.length === 0) {
      return false;
    }

    const timestamp = Number.parseInt(timestampStr, 10);
    if (!Number.isFinite(timestamp) || Math.abs(nowSeconds - timestamp) > tolerance) {
      return false;
    }

    const expected = createHmac("sha256", secret)
      .update(`${timestamp}.${input.rawBody}`, "utf8")
      .digest("hex");

    return v1Signatures.some((sig) => constantTimeHexEqual(expected, sig));
  }

  // 2. Fallback to V1 headers: X-Bachs-Timestamp + X-Bachs-Signature
  const tsHeader = input.timestampHeader?.trim();
  const sigHeader = input.signatureV1Header?.trim();
  if (!tsHeader || !sigHeader) {
    return false;
  }

  const timestamp = Number.parseInt(tsHeader, 10);
  if (!Number.isFinite(timestamp) || Math.abs(nowSeconds - timestamp) > tolerance) {
    return false;
  }

  const expected = createHmac("sha256", secret)
    .update(`${timestamp}.${input.rawBody}`, "utf8")
    .digest("hex");

  return constantTimeHexEqual(expected, sigHeader);
}
