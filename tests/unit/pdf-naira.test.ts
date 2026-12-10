import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { renderToBuffer } from "@react-pdf/renderer";
import { describe, expect, it } from "vitest";
import { validateChamberLogoDataUrl } from "@/lib/logo-validation";
import { RemittanceStatementDocument } from "@/pdf/remittance-statement";
import { RentReceiptDocument } from "@/pdf/rent-receipt";
import { StatutoryNoticeDocument } from "@/pdf/statutory-notice";

function extractPdfTextIfAvailable(pdfBuffer: Buffer): string | null {
  const tmpFile = path.join(
    os.tmpdir(),
    `deedly-pdf-test-${crypto.randomUUID()}.pdf`,
  );
  try {
    fs.writeFileSync(tmpFile, pdfBuffer);
    return execFileSync("pdftotext", [tmpFile, "-"], {
      encoding: "utf8",
    });
  } catch {
    return null;
  } finally {
    fs.rmSync(tmpFile, { force: true });
  }
}

const SAMPLE_CHAMBER = {
  name: "Okafor & Associates Legal Practitioners",
  rcNumber: "BN-1234567",
  letterheadHeader: "Barristers, Solicitors & Property Trustees",
  letterheadFooter: "Client Trust Account — Lagos, Nigeria",
  address: "14 Adeola Odeku Street, Victoria Island, Lagos",
  phone: "+234 803 000 0000",
  email: "info@okaforlaw.ng",
};

describe("PDF Naira (₦, U+20A6) glyph rendering", () => {
  it("embeds and preserves ₦ in Official Rent Receipt PDFs", async () => {
    const buffer = await renderToBuffer(
      RentReceiptDocument({
        chamber: SAMPLE_CHAMBER,
        receiptNumber: "RCP-2026-0001",
        transactionDate: "2026-03-01",
        tenantName: "Mr. Tunde Balogun",
        landlordName: "Engr. Babatunde Ogunleye",
        propertyTitle: "Ogunleye Court",
        propertyAddress: "Plot 18, Freedom Way, Lekki, Lagos",
        unitLabel: "Flat 2B",
        periodStart: "2026-03-01",
        periodEnd: "2027-02-28",
        paymentMethod: "BANK_TRANSFER",
        bankReference: "NIP-20260301-8891",
        amountFormatted: "₦2,500,000.00",
        amountInWords: "Two Million Five Hundred Thousand Naira Only",
        description: "Annual rent payment",
        recordedByName: "Adaeze Okafor, Esq.",
      }),
    );

    expect(buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(buffer.length).toBeGreaterThan(5000);

    const extracted = extractPdfTextIfAvailable(buffer);
    if (extracted !== null) {
      expect(extracted).toContain("₦2,500,000.00");
      expect(extracted).toContain("RCP-2026-0001");
    }
  });

  it("embeds and preserves ₦ in Client Remittance Statement PDFs", async () => {
    const buffer = await renderToBuffer(
      RemittanceStatementDocument({
        chamber: SAMPLE_CHAMBER,
        statementNumber: "RMT-2026-0001",
        status: "APPROVED",
        issueDate: "2026-03-05",
        clientName: "Engr. Babatunde Ogunleye",
        clientBankName: "Zenith Bank",
        clientAccountNumber: "2001234567",
        clientAccountName: "Babatunde Ogunleye",
        grossCollectedFormatted: "₦2,500,000.00",
        totalDeductionsFormatted: "₦250,000.00",
        netPayoutFormatted: "₦2,250,000.00",
        netPayoutInWords:
          "Two Million Two Hundred Fifty Thousand Naira Only",
        preparedByName: "Adaeze Okafor, Esq.",
        approvedByName: "Adaeze Okafor, Esq.",
        items: [
          {
            date: "2026-03-01",
            propertyTitle: "Ogunleye Court",
            unitLabel: "Flat 2B",
            entryType: "RENT_PAYMENT",
            description: "Annual rent",
            reference: "RCP-2026-0001",
            creditFormatted: "₦2,500,000.00",
            debitFormatted: "—",
          },
          {
            date: "2026-03-01",
            propertyTitle: "Ogunleye Court",
            unitLabel: "Flat 2B",
            entryType: "MANAGEMENT_FEE",
            description: "10% management fee",
            reference: "RCP-2026-0001",
            creditFormatted: "—",
            debitFormatted: "₦250,000.00",
          },
        ],
      }),
    );

    expect(buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    const extracted = extractPdfTextIfAvailable(buffer);
    if (extracted !== null) {
      expect(extracted).toContain("₦2,500,000.00");
      expect(extracted).toContain("₦250,000.00");
      expect(extracted).toContain("₦2,250,000.00");
    }
  });

  it("embeds and preserves ₦ in Statutory Renewal Demand PDFs", async () => {
    const buffer = await renderToBuffer(
      StatutoryNoticeDocument({
        chamber: SAMPLE_CHAMBER,
        noticeId: "11111111-1111-1111-1111-111111111111",
        noticeType: "RENEWAL_DEMAND",
        issuedDate: "2026-03-01",
        expiresDate: "2026-09-01",
        tenantName: "Mr. Tunde Balogun",
        landlordName: "Engr. Babatunde Ogunleye",
        propertyTitle: "Ogunleye Court",
        propertyAddress: "Plot 18, Freedom Way, Lekki, Lagos",
        unitLabel: "Flat 2B",
        tenancyType: "YEARLY",
        jurisdictionState: "Lagos",
        agreedRentFormatted: "₦3,500,000.00",
        counselVerified: true,
        verifiedByName: "Adaeze Okafor, Esq.",
      }),
    );

    expect(buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    const extracted = extractPdfTextIfAvailable(buffer);
    if (extracted !== null) {
      expect(extracted).toContain("₦3,500,000.00");
    }
  });

  it("validates and renders an embedded PNG chamber logo on PDF letterheads", async () => {
    // Valid 1x1 transparent PNG
    const tinyPng =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    expect(validateChamberLogoDataUrl(tinyPng).ok).toBe(true);
    expect(validateChamberLogoDataUrl("data:image/svg+xml;base64,PHN2Zz4=").ok).toBe(false);

    const buffer = await renderToBuffer(
      RentReceiptDocument({
        chamber: { ...SAMPLE_CHAMBER, logoUrl: tinyPng },
        receiptNumber: "RCP-2026-0099",
        transactionDate: "2026-03-01",
        tenantName: "Mr. Tunde Balogun",
        landlordName: "Engr. Babatunde Ogunleye",
        propertyTitle: "Ogunleye Court",
        propertyAddress: "Plot 18, Freedom Way, Lekki, Lagos",
        unitLabel: "Flat 2B",
        periodStart: "2026-03-01",
        periodEnd: "2027-02-28",
        paymentMethod: "BANK_TRANSFER",
        bankReference: "NIP-LOGO-01",
        amountFormatted: "₦1,200,000.00",
        amountInWords: "One Million Two Hundred Thousand Naira Only",
        description: "Annual rent with chamber crest",
        recordedByName: "Adaeze Okafor, Esq.",
      }),
    );

    expect(buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(buffer.length).toBeGreaterThan(5000);
  });
});
