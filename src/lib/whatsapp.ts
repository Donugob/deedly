export function normalizeNigerianPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0") && digits.length === 11) {
    return `234${digits.slice(1)}`;
  }
  return digits;
}

export function buildReceiptWhatsAppText(params: {
  chamberName: string;
  tenantName: string;
  receiptNumber: string;
  amountFormatted: string;
  propertyTitle: string;
  unitLabel: string;
  periodStart?: string | null;
  periodEnd?: string | null;
}): string {
  const periodLine =
    params.periodStart && params.periodEnd
      ? `Period covered: ${params.periodStart} to ${params.periodEnd}\n`
      : "";

  return [
    `OFFICIAL RENT RECEIPT — ${params.chamberName}`,
    `Receipt No: ${params.receiptNumber}`,
    `Tenant: ${params.tenantName}`,
    `Premises: ${params.unitLabel}, ${params.propertyTitle}`,
    `Amount received: ${params.amountFormatted}`,
    periodLine.trim(),
    `Thank you for your payment.`,
  ]
    .filter(Boolean)
    .join("\n");
}

export function buildWhatsAppUrl(phone: string, text: string): string {
  const normalized = normalizeNigerianPhone(phone);
  const encoded = encodeURIComponent(text);
  return normalized
    ? `https://wa.me/${normalized}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}
