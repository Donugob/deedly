import { formatEntryType, formatFundBucket } from "./labels";

const FORMULA_TRIGGER = /^[=+\-@\t\r]/;
const PURE_NEGATIVE_NUMBER = /^-\d+(\.\d+)?$/;

/**
 * Escapes a CSV cell according to RFC-4180 and neutralizes spreadsheet
 * formula injection (OWASP: prefix leading =, +, -, @, tab, CR with '),
 * while preserving pure negative decimal amounts so Excel SUM() works natively.
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  let str = String(value);
  if (FORMULA_TRIGGER.test(str) && !PURE_NEGATIVE_NUMBER.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export interface LedgerCsvRow {
  transactionDate: string;
  receiptNumber: string | null;
  clientName: string;
  propertyTitle: string;
  fundBucket: string;
  entryType: string;
  direction: string;
  currency: string;
  amountMinor: bigint;
  paymentMethod: string | null;
  bankReference: string | null;
  expenseInstructionRef: string | null;
  description: string;
}

function minorToMajorDecimal(minor: bigint): string {
  const neg = minor < 0n;
  const abs = neg ? -minor : minor;
  const whole = abs / 100n;
  const frac = abs % 100n;
  return `${neg ? "-" : ""}${whole.toString()}.${frac.toString().padStart(2, "0")}`;
}

export function buildLedgerCsv(rows: readonly LedgerCsvRow[]): string {
  const headers = [
    "Date",
    "Receipt No",
    "Landlord",
    "Property",
    "Fund Bucket",
    "Entry Type",
    "Direction",
    "Currency",
    "Amount",
    "Payment Method",
    "Bank Reference",
    "Instruction Ref",
    "Description",
  ];

  const lines = [headers.map(escapeCsvCell).join(",")];

  for (const r of rows) {
    const signedMinor = r.direction === "DEBIT" ? -r.amountMinor : r.amountMinor;
    lines.push(
      [
        r.transactionDate,
        r.receiptNumber ?? "",
        r.clientName,
        r.propertyTitle,
        formatFundBucket(r.fundBucket),
        formatEntryType(r.entryType),
        r.direction,
        r.currency.trim(),
        minorToMajorDecimal(signedMinor),
        r.paymentMethod ?? "",
        r.bankReference ?? "",
        r.expenseInstructionRef ?? "",
        r.description,
      ]
        .map(escapeCsvCell)
        .join(","),
    );
  }

  return `${lines.join("\r\n")}\r\n`;
}
