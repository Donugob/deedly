/**
 * NDPA 2023 PII hygiene helpers.
 */

export function maskIdNumber(idNumber: string | null | undefined): string {
  if (!idNumber) return "—";
  const trimmed = idNumber.trim();
  if (trimmed.length <= 4) return "••••";
  return `${"•".repeat(Math.min(6, trimmed.length - 4))}${trimmed.slice(-4)}`;
}

export function maskAccountNumber(accountNumber: string | null | undefined): string {
  if (!accountNumber) return "—";
  const trimmed = accountNumber.trim();
  if (trimmed.length <= 4) return trimmed;
  return `${"•".repeat(Math.max(0, trimmed.length - 4))}${trimmed.slice(-4)}`;
}
