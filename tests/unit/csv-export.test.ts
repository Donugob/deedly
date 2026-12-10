import { describe, expect, it } from "vitest";
import { buildLedgerCsv, escapeCsvCell } from "@/lib/csv";

describe("CSV ledger export & OWASP formula-injection guard", () => {
  it("quotes commas, quotes, and newlines per RFC-4180", () => {
    expect(escapeCsvCell('Flat 2, "Bourdillon" Court')).toBe(
      '"Flat 2, ""Bourdillon"" Court"',
    );
    expect(escapeCsvCell("Line 1\nLine 2")).toBe('"Line 1\nLine 2"');
    expect(escapeCsvCell(null)).toBe("");
  });

  it("neutralizes spreadsheet formula-injection triggers (=, +, -, @)", () => {
    expect(escapeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(escapeCsvCell("+1+1")).toBe("'+1+1");
    expect(escapeCsvCell("-2+3")).toBe("'-2+3");
    expect(escapeCsvCell("@SUM(A1:A10)")).toBe("'@SUM(A1:A10)");
  });

  it("formats signed major-unit amounts and human labels cleanly", () => {
    const csv = buildLedgerCsv([
      {
        transactionDate: "2026-12-08",
        receiptNumber: "RCP-2026-0001",
        clientName: "Chief Adewale",
        propertyTitle: "Ikoyi Court",
        fundBucket: "LANDLORD_TRUST",
        entryType: "RENT_PAYMENT",
        direction: "CREDIT",
        currency: "NGN",
        amountMinor: 350_000_000n,
        paymentMethod: "BANK_TRANSFER",
        bankReference: "NIP-12345",
        expenseInstructionRef: null,
        description: "Annual rent payment",
      },
      {
        transactionDate: "2026-12-08",
        receiptNumber: null,
        clientName: "Chief Adewale",
        propertyTitle: "Ikoyi Court",
        fundBucket: "LANDLORD_TRUST",
        entryType: "PROPERTY_EXPENSE",
        direction: "DEBIT",
        currency: "NGN",
        amountMinor: 5_000_000n,
        paymentMethod: "BANK_TRANSFER",
        bankReference: null,
        expenseInstructionRef: "Letter #12",
        description: "Roof repair",
      },
    ]);

    expect(csv).toContain("Date,Receipt No,Landlord,Property,Fund Bucket");
    expect(csv).toContain(",3500000.00,");
    expect(csv).toContain(",-50000.00,");
    expect(csv).toContain("Rent payment");
    expect(csv).not.toContain("LANDLORD_TRUST");
  });
});
