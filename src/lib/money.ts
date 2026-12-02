/**
 * Exact integer minor-unit currency arithmetic (kobo / cents).
 * Never use floating-point math for fiduciary calculations.
 */

const CURRENCY_SYMBOLS: Record<string, string> = {
  NGN: "₦",
  USD: "$",
  GBP: "£",
  EUR: "€",
};

/**
 * Computes commission fee in minor units using BigInt half-up rounding.
 * Example: 1000 bps = 10.00%.
 */
export function calculateFeeMinor(
  amountMinor: bigint,
  commissionBps: number,
): bigint {
  if (amountMinor < 0n) {
    throw new RangeError("amountMinor must be non-negative");
  }
  if (!Number.isInteger(commissionBps) || commissionBps < 0 || commissionBps > 10000) {
    throw new RangeError("commissionBps must be an integer between 0 and 10000");
  }
  return (amountMinor * BigInt(commissionBps) + 5000n) / 10000n;
}

/**
 * Parses a decimal major-unit string (e.g. "2500000.50" or "2,500,000") into
 * exact minor units (BigInt kobo/cents) without float precision loss.
 */
export function parseMajorToMinor(input: string): bigint {
  const cleaned = input.replace(/[\s,₦$£€]/g, "").trim();
  if (!/^-?\d+(\.\d{1,2})?$/.test(cleaned)) {
    throw new Error(`Invalid monetary amount: "${input}"`);
  }
  const negative = cleaned.startsWith("-");
  const unsigned = negative ? cleaned.slice(1) : cleaned;
  const [wholePart, fracPart = ""] = unsigned.split(".");
  const paddedFrac = fracPart.padEnd(2, "0");
  const minor = BigInt(wholePart) * 100n + BigInt(paddedFrac);
  return negative ? -minor : minor;
}

/**
 * Serializes BigInt minor units safely across RSC / JSON boundaries.
 */
export function serializeMinor(value: bigint): string {
  return value.toString();
}

/**
 * Formats minor units into human-readable currency string for tabular display.
 */
export function formatMinorUnits(
  amountMinor: bigint | string | number,
  currency = "NGN",
): string {
  const value =
    typeof amountMinor === "bigint"
      ? amountMinor
      : typeof amountMinor === "string"
        ? BigInt(amountMinor)
        : BigInt(Math.trunc(amountMinor));

  const negative = value < 0n;
  const abs = negative ? -value : value;
  const whole = abs / 100n;
  const frac = (abs % 100n).toString().padStart(2, "0");
  const wholeFormatted = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const symbol = CURRENCY_SYMBOLS[currency.toUpperCase()] ?? `${currency.toUpperCase()} `;
  return `${negative ? "-" : ""}${symbol}${wholeFormatted}.${frac}`;
}

export function formatBpsAsPercent(bps: number): string {
  return `${(bps / 100).toFixed(2).replace(/\.00$/, "")}%`;
}

const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];
const TENS = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];
const SCALES = ["", "Thousand", "Million", "Billion", "Trillion"];

function chunkToWords(n: number): string {
  const parts: string[] = [];
  if (n >= 100) {
    parts.push(`${ONES[Math.floor(n / 100)]} Hundred`);
    n %= 100;
  }
  if (n >= 20) {
    parts.push(TENS[Math.floor(n / 10)]);
    if (n % 10 > 0) parts.push(ONES[n % 10]);
  } else if (n > 0) {
    parts.push(ONES[n]);
  }
  return parts.join(" ");
}

function integerToWords(n: bigint): string {
  if (n === 0n) return "Zero";
  const parts: string[] = [];
  let remaining = n;
  let scaleIdx = 0;
  while (remaining > 0n && scaleIdx < SCALES.length) {
    const chunk = Number(remaining % 1000n);
    if (chunk > 0) {
      const chunkWords = chunkToWords(chunk);
      parts.unshift(
        SCALES[scaleIdx] ? `${chunkWords} ${SCALES[scaleIdx]}` : chunkWords,
      );
    }
    remaining /= 1000n;
    scaleIdx += 1;
  }
  return parts.join(" ");
}

const CURRENCY_UNITS: Record<string, { major: string; minor: string }> = {
  NGN: { major: "Naira", minor: "Kobo" },
  USD: { major: "Dollars", minor: "Cents" },
  GBP: { major: "Pounds", minor: "Pence" },
  EUR: { major: "Euros", minor: "Cents" },
};

export function minorToWords(amountMinor: bigint, currency = "NGN"): string {
  const abs = amountMinor < 0n ? -amountMinor : amountMinor;
  const whole = abs / 100n;
  const frac = abs % 100n;
  const unit = CURRENCY_UNITS[currency.toUpperCase()] ?? {
    major: currency.toUpperCase(),
    minor: "Minor Units",
  };
  const wholeWords = `${integerToWords(whole)} ${unit.major}`;
  if (frac === 0n) {
    return `${wholeWords} Only`;
  }
  return `${wholeWords}, ${integerToWords(frac)} ${unit.minor} Only`;
}
