import { describe, expect, it } from "vitest";
import {
  formatDateRange,
  formatDisplayDate,
  formatLongDate,
} from "@/lib/dates";
import {
  formatAuditEvent,
  formatAuditTable,
  formatCycleStatus,
  formatDocumentCategory,
  formatEntryType,
  formatFundBucket,
  formatRemittanceStatus,
  formatRole,
  formatTenancyStatus,
} from "@/lib/labels";
import {
  buildReceiptWhatsAppText,
  buildRemittanceWhatsAppText,
  buildRenewalWhatsAppText,
} from "@/lib/whatsapp";

describe("human date formatters", () => {
  it("formats ISO dates to Nigerian/UK DD MMM YYYY without timezone drift", () => {
    expect(formatDisplayDate("2026-12-05")).toBe("5 Dec 2026");
    expect(formatDisplayDate("2024-02-29")).toBe("29 Feb 2024");
    expect(formatDisplayDate(null)).toBe("—");
    expect(formatDisplayDate("")).toBe("—");
    expect(formatDisplayDate("As agreed")).toBe("As agreed");
  });

  it("formats formal long dates and date ranges cleanly", () => {
    expect(formatLongDate("2026-12-05")).toBe("5 December 2026");
    expect(formatDateRange("2026-03-01", "2027-02-28")).toBe(
      "1 Mar 2026 – 28 Feb 2027",
    );
    expect(formatDateRange(null, null)).toBe("—");
  });
});

describe("human language labels and audit event summaries", () => {
  it("maps database enums to plain legal/property English", () => {
    expect(formatTenancyStatus("TERMINATED")).toBe("Ended");
    expect(formatTenancyStatus("IN_LITIGATION")).toBe("In court");
    expect(formatCycleStatus("OPEN")).toBe("Unpaid");
    expect(formatCycleStatus("PAID")).toBe("Paid in full");
    expect(formatEntryType("CLIENT_REMITTANCE")).toBe("Landlord payout");
    expect(formatFundBucket("LANDLORD_TRUST")).toBe("Landlord funds");
    expect(formatDocumentCategory("TITLE_DEED")).toBe("Title deed / C of O");
    expect(formatRemittanceStatus("PAID")).toBe("Paid out");
    expect(formatRole("PRINCIPAL")).toBe("Principal");
    expect(formatAuditTable("ledger_entries")).toBe("Payments");
  });

  it("converts raw audit actions and metadata into plain-English sentences", () => {
    expect(
      formatAuditEvent("RENT_PAYMENT_LOGGED", "ledger_entries", {
        receiptNumber: "RCP-2026-0009",
      }),
    ).toBe("Recorded rent payment (Receipt RCP-2026-0009)");

    expect(
      formatAuditEvent("TENANCY_TERMINATED", "tenancies", {
        reason: "Lease ended and keys returned",
      }),
    ).toBe("Ended tenancy (Lease ended and keys returned)");

    expect(
      formatAuditEvent("DOCUMENT_DOWNLOADED", "documents", {
        fileName: "Deed_of_Assignment.pdf",
      }),
    ).toBe('Viewed private document "Deed_of_Assignment.pdf"');
  });
});

describe("WhatsApp share text builders", () => {
  it("formats receipt, remittance, and renewal texts with human dates", () => {
    const receipt = buildReceiptWhatsAppText({
      chamberName: "Okafor & Associates",
      tenantName: "Mr. Tunde Balogun",
      receiptNumber: "RCP-2026-0001",
      amountFormatted: "₦2,500,000.00",
      propertyTitle: "Adeyemi Court",
      unitLabel: "Flat 1A",
      periodStart: "2026-03-01",
      periodEnd: "2027-02-28",
    });
    expect(receipt).toContain("1 Mar 2026 – 28 Feb 2027");
    expect(receipt).toContain("₦2,500,000.00");

    const remittance = buildRemittanceWhatsAppText({
      chamberName: "Okafor & Associates",
      clientName: "Chief Adeyemi",
      statementNumber: "RMT-2026-0001",
      grossFormatted: "₦2,500,000.00",
      deductionsFormatted: "₦250,000.00",
      netFormatted: "₦2,250,000.00",
      statusLabel: "Paid out",
      bankReference: "NIP-12345",
    });
    expect(remittance).toContain("RMT-2026-0001");
    expect(remittance).toContain("Net payout: ₦2,250,000.00");
    expect(remittance).toContain("NIP-12345");

    const renewal = buildRenewalWhatsAppText({
      chamberName: "Okafor & Associates",
      tenantName: "Mr. Tunde Balogun",
      unitLabel: "Flat 1A",
      propertyTitle: "Adeyemi Court",
      expiresDate: "2027-02-28",
      agreedRentFormatted: "₦3,500,000.00",
    });
    expect(renewal).toContain("28 Feb 2027");
    expect(renewal).toContain("₦3,500,000.00");
  });
});
