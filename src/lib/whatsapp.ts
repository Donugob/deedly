import { formatDateRange, formatDisplayDate } from "./dates";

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
      ? `Period covered: ${formatDateRange(params.periodStart, params.periodEnd)}`
      : "";

  return [
    `OFFICIAL RENT RECEIPT — ${params.chamberName}`,
    `Receipt No: ${params.receiptNumber}`,
    `Tenant: ${params.tenantName}`,
    `Premises: ${params.unitLabel}, ${params.propertyTitle}`,
    `Amount received: ${params.amountFormatted}`,
    periodLine,
    `Thank you for your payment.`,
  ]
    .filter(Boolean)
    .join("\n");
}

export function buildRemittanceWhatsAppText(params: {
  chamberName: string;
  clientName: string;
  statementNumber: string;
  grossFormatted: string;
  deductionsFormatted: string;
  netFormatted: string;
  statusLabel: string;
  bankReference?: string | null;
}): string {
  return [
    `LANDLORD PAYOUT STATEMENT — ${params.chamberName}`,
    `Statement No: ${params.statementNumber}`,
    `Landlord: ${params.clientName}`,
    `Status: ${params.statusLabel}`,
    `Gross rent collected: ${params.grossFormatted}`,
    `Fees & expenses: -${params.deductionsFormatted}`,
    `Net payout: ${params.netFormatted}`,
    params.bankReference ? `Bank reference: ${params.bankReference}` : "",
    `Formal PDF statement is available from our chambers.`,
  ]
    .filter(Boolean)
    .join("\n");
}

export function buildRenewalWhatsAppText(params: {
  chamberName: string;
  tenantName: string;
  unitLabel: string;
  propertyTitle: string;
  expiresDate?: string | null;
  agreedRentFormatted: string;
}): string {
  return [
    `RENT RENEWAL REMINDER — ${params.chamberName}`,
    `Dear ${params.tenantName},`,
    `This is a polite reminder regarding your tenancy at ${params.unitLabel}, ${params.propertyTitle}.`,
    params.expiresDate
      ? `Current rent period ends on: ${formatDisplayDate(params.expiresDate)}`
      : "",
    `Agreed renewal rent: ${params.agreedRentFormatted}`,
    `Kindly reach out to our chambers to confirm renewal and receive payment details.`,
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
