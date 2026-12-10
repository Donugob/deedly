export const SUPPORT_CURRENCIES = ["NGN", "USD"] as const;
export type SupportCurrency = (typeof SUPPORT_CURRENCIES)[number];

export interface SupportCurrencyConfig {
  symbol: string;
  min: number;
  max: number;
  presets: readonly number[];
  defaultAmount: number;
}

export const SUPPORT_LIMITS: Record<SupportCurrency, SupportCurrencyConfig> = {
  NGN: {
    symbol: "₦",
    min: 500,
    max: 5_000_000,
    presets: [5000, 10000, 20000, 50000],
    defaultAmount: 10000,
  },
  USD: {
    symbol: "$",
    min: 2,
    max: 5000,
    presets: [5, 15, 25, 50],
    defaultAmount: 15,
  },
};

export function resolveBachsBaseUrl(apiKey: string): string {
  return apiKey.trim().startsWith("sk_sandbox_")
    ? "https://sandbox-api.bachs.io"
    : "https://api.bachs.io";
}

/**
 * Bachs API expects monetary amounts as decimal strings at standard currency
 * precision (e.g. "5000.00"), NOT integer minor units.
 */
export function formatBachsDecimalAmount(amount: number): string {
  return amount.toFixed(2);
}

export function formatSupportDisplayAmount(
  amount: number,
  currency: SupportCurrency,
): string {
  const cfg = SUPPORT_LIMITS[currency];
  const hasCents = Math.abs(amount - Math.round(amount)) > 1e-6;
  const formatted = new Intl.NumberFormat("en-NG", {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(amount);
  return `${cfg.symbol}${formatted}`;
}

export function validateSupportAmount(
  currency: SupportCurrency,
  amount: number,
): { ok: true; formatted: string } | { ok: false; error: string } {
  const cfg = SUPPORT_LIMITS[currency];
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, error: "Enter a valid support amount." };
  }
  if (amount < cfg.min) {
    return {
      ok: false,
      error: `Minimum ${currency} support amount is ${formatSupportDisplayAmount(cfg.min, currency)}.`,
    };
  }
  if (amount > cfg.max) {
    return {
      ok: false,
      error: `Maximum single ${currency} support amount is ${formatSupportDisplayAmount(cfg.max, currency)}.`,
    };
  }
  return { ok: true, formatted: formatBachsDecimalAmount(amount) };
}

export function isTrustedBachsCheckoutUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return host === "bachs.io" || host.endsWith(".bachs.io");
  } catch {
    return false;
  }
}

export interface CreateBachsCheckoutInput {
  apiKey: string;
  amount: number;
  currency: SupportCurrency;
  successUrl: string;
  cancelUrl: string;
  note?: string;
  chamberName?: string;
  supporterEmail?: string;
  supporterName?: string;
}

export async function createBachsSupportCheckoutSession(
  input: CreateBachsCheckoutInput,
): Promise<{ checkoutId: string | null; checkoutUrl: string }> {
  const check = validateSupportAmount(input.currency, input.amount);
  if (!check.ok) {
    throw new Error(check.error);
  }

  const baseUrl = resolveBachsBaseUrl(input.apiKey);
  const metadata: Record<string, string> = {
    source: "deedly_support",
  };
  if (input.note?.trim()) {
    metadata.note = input.note.trim().slice(0, 160);
  }
  if (input.chamberName?.trim()) {
    metadata.chamber = input.chamberName.trim().slice(0, 120);
  }
  if (input.supporterEmail?.trim()) {
    metadata.supporter_email = input.supporterEmail.trim().slice(0, 160);
  }
  if (input.supporterName?.trim()) {
    metadata.supporter_name = input.supporterName.trim().slice(0, 120);
  }

  const res = await fetch(`${baseUrl}/v1/checkout-sessions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${input.apiKey.trim()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      pricing: {
        amount: check.formatted,
        currency: input.currency,
      },
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
      metadata,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  const payload = (await res.json().catch(() => null)) as {
    checkout_id?: string;
    checkout_url?: string;
    data?: { checkout_id?: string; checkout_url?: string };
    code?: string;
    message?: string;
    error?: string | { code?: string; message?: string };
    details?: { max_allowed_amount?: string; currency?: string };
  } | null;

  if (!res.ok) {
    const errCode =
      payload?.code ||
      (typeof payload?.error === "object" ? payload.error?.code : undefined);
    if (errCode === "DEPOSIT_LIMIT_EXCEEDED" && payload?.details?.max_allowed_amount) {
      throw new Error(
        `That amount exceeds the current checkout limit (${payload.details.currency || input.currency} ${payload.details.max_allowed_amount}). Please try a smaller amount.`,
      );
    }
    const apiMsg =
      payload?.message ||
      (typeof payload?.error === "object"
        ? payload.error?.message
        : typeof payload?.error === "string"
          ? payload.error
          : undefined);
    throw new Error(
      apiMsg || "Unable to start Bachs checkout right now. Please try again.",
    );
  }

  const checkoutUrl = payload?.checkout_url || payload?.data?.checkout_url;
  const checkoutId = payload?.checkout_id || payload?.data?.checkout_id || null;

  if (!checkoutUrl || !isTrustedBachsCheckoutUrl(checkoutUrl)) {
    throw new Error("Received an invalid checkout link from payment provider.");
  }

  return { checkoutId, checkoutUrl };
}
