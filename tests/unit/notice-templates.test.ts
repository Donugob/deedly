import { renderToBuffer } from "@react-pdf/renderer";
import { describe, expect, it } from "vitest";
import {
  generateDefaultNoticeBody,
  getNoticeHeading,
  splitNoticeBodyParagraphs,
} from "@/lib/notice-templates";
import { StatutoryNoticeDocument } from "@/pdf/statutory-notice";

describe("statutory notice templates & custom wording", () => {
  it("generates default Nigerian legal wording and splits custom paragraphs cleanly", () => {
    const ntqBody = generateDefaultNoticeBody({
      noticeType: "NOTICE_TO_QUIT",
      chamberName: "Okafor & Partners",
      landlordName: "Chief Adewale Okafor",
      tenantName: "Mr. Emeka Nwosu",
      propertyTitle: "Adewale Court",
      propertyAddress: "14 Bourdillon Road, Ikoyi, Lagos",
      unitLabel: "Flat 1A",
      tenancyType: "YEARLY",
      jurisdictionState: "Lagos",
      expiresDateFormatted: "31 December 2026",
      agreedRentFormatted: "₦4,500,000.00",
    });

    expect(getNoticeHeading("NOTICE_TO_QUIT")).toBe("STATUTORY NOTICE TO QUIT");
    expect(ntqBody).toContain("Okafor & Partners");
    expect(ntqBody).toContain("Chief Adewale Okafor");
    expect(ntqBody).toContain("31 December 2026");

    const custom =
      "Pursuant to Clause 4(b) of the Tenancy Agreement.\n\nKindly settle arrears of ₦1,250,000.00 and deliver up possession.\n\n";
    expect(splitNoticeBodyParagraphs(custom)).toEqual([
      "Pursuant to Clause 4(b) of the Tenancy Agreement.",
      "Kindly settle arrears of ₦1,250,000.00 and deliver up possession.",
    ]);
  });

  it("renders a valid PDF when customBody is supplied", async () => {
    const pdfBuf = await renderToBuffer(
      StatutoryNoticeDocument({
        chamber: {
          name: "Okafor & Partners",
          address: "14 Bourdillon Road, Ikoyi, Lagos",
          email: "chambers@example.com",
          phone: "+2348000000000",
        },
        noticeId: "11111111-1111-1111-1111-111111111111",
        noticeType: "NOTICE_TO_QUIT",
        issuedDate: "10 December 2026",
        expiresDate: "30 June 2027",
        tenantName: "Mr. Emeka Nwosu",
        landlordName: "Chief Adewale Okafor",
        propertyTitle: "Adewale Court",
        propertyAddress: "14 Bourdillon Road, Ikoyi, Lagos",
        unitLabel: "Flat 1A",
        tenancyType: "YEARLY",
        jurisdictionState: "Lagos",
        agreedRentFormatted: "₦4,500,000.00",
        counselVerified: true,
        verifiedByName: "Ngozi Okafor SAN",
        customBody:
          "WE, Okafor & Partners, pursuant to Clause 4(b) of the Lease, hereby give you formal Notice to Quit.\n\nAll arrears of ₦750,000.00 must be settled before yielding up keys.",
      }),
    );

    expect(pdfBuf.subarray(0, 5).toString("utf8")).toBe("%PDF-");
  });
});
