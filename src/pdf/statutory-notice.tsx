import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import {
  generateDefaultNoticeParagraphs,
  getNoticeHeading,
  splitNoticeBodyParagraphs,
} from "@/lib/notice-templates";
import { ensurePdfFontsRegistered, PDF_FONT_FAMILY } from "./fonts";
import { PdfFooter, PdfLetterhead, type ChamberLetterheadInfo } from "./letterhead";

ensurePdfFontsRegistered();

const styles = StyleSheet.create({
  page: {
    paddingTop: 36,
    paddingBottom: 64,
    paddingHorizontal: 44,
    fontFamily: PDF_FONT_FAMILY,
    fontSize: 10.5,
    lineHeight: 1.5,
    color: "#0F172A",
    backgroundColor: "#FFFFFF",
  },
  watermarkBanner: {
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#991B1B",
    padding: 8,
    marginBottom: 14,
    textAlign: "center",
    fontSize: 9,
    fontWeight: 700,
    color: "#991B1B",
  },
  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 16,
    fontSize: 9.5,
    color: "#475569",
  },
  addressee: {
    marginBottom: 16,
  },
  heading: {
    fontSize: 12,
    fontWeight: 700,
    textAlign: "center",
    textDecoration: "underline",
    marginBottom: 14,
    color: "#113A2F",
  },
  paragraph: {
    marginBottom: 11,
    textAlign: "justify",
  },
  signatureBlock: {
    marginTop: 28,
    width: "55%",
  },
  sigLine: {
    borderBottomWidth: 0.75,
    borderBottomColor: "#64748B",
    height: 30,
    marginBottom: 5,
  },
  sigText: {
    fontSize: 9.5,
    color: "#334155",
  },
});

export interface StatutoryNoticePdfProps {
  chamber: ChamberLetterheadInfo;
  noticeId: string;
  noticeType: "RENEWAL_DEMAND" | "NOTICE_TO_QUIT" | "SEVEN_DAY_INTENTION";
  issuedDate: string;
  expiresDate: string;
  tenantName: string;
  landlordName: string;
  propertyTitle: string;
  propertyAddress: string;
  unitLabel: string;
  tenancyType: string;
  jurisdictionState: string;
  agreedRentFormatted: string;
  counselVerified: boolean;
  verifiedByName?: string | null;
  landlordInstructionRef?: string | null;
  customBody?: string | null;
}

export function StatutoryNoticeDocument(props: StatutoryNoticePdfProps) {
  ensurePdfFontsRegistered();
  const heading = getNoticeHeading(props.noticeType);
  const customParagraphs = props.customBody?.trim()
    ? splitNoticeBodyParagraphs(props.customBody)
    : [];
  const paragraphs =
    customParagraphs.length > 0
      ? customParagraphs
      : generateDefaultNoticeParagraphs({
          noticeType: props.noticeType,
          chamberName: props.chamber.name,
          landlordName: props.landlordName,
          tenantName: props.tenantName,
          propertyTitle: props.propertyTitle,
          propertyAddress: props.propertyAddress,
          unitLabel: props.unitLabel,
          tenancyType: props.tenancyType,
          jurisdictionState: props.jurisdictionState,
          expiresDateFormatted: props.expiresDate,
          agreedRentFormatted: props.agreedRentFormatted,
        });

  return (
    <Document title={`${heading} — ${props.tenantName}`} author={props.chamber.name}>
      <Page size="A4" style={styles.page}>
        <PdfLetterhead chamber={props.chamber} />

        {!props.counselVerified && props.noticeType !== "RENEWAL_DEMAND" ? (
          <View style={styles.watermarkBanner}>
            <Text>
              DRAFT — PENDING COUNSEL APPROVAL. DO NOT SERVE UNTIL DATES AND WORDING ARE APPROVED BY COUNSEL.
            </Text>
          </View>
        ) : null}

        <View style={styles.metaRow}>
          <Text>
            Our Ref: {props.landlordInstructionRef || `NTC-${props.noticeId.slice(0, 8).toUpperCase()}`}
          </Text>
          <Text>Date: {props.issuedDate}</Text>
        </View>

        <View style={styles.addressee}>
          <Text style={{ fontWeight: 700 }}>TO: {props.tenantName}</Text>
          <Text>{props.unitLabel}, {props.propertyTitle}</Text>
          <Text>{props.propertyAddress}</Text>
        </View>

        <Text style={styles.heading}>{heading}</Text>

        {paragraphs.map((paragraph, idx) => (
          <Text key={idx} style={styles.paragraph}>
            {paragraph}
          </Text>
        ))}

        <View style={styles.signatureBlock}>
          <Text style={styles.sigText}>Dated this {props.issuedDate}.</Text>
          <View style={styles.sigLine} />
          <Text style={[styles.sigText, { fontWeight: 700 }]}>
            {props.verifiedByName || "Solicitors to the Landlord"}
          </Text>
          <Text style={styles.sigText}>For: {props.chamber.name}</Text>
        </View>

        <PdfFooter
          chamber={props.chamber}
          documentRef={`NTC-${props.noticeId.slice(0, 8).toUpperCase()}`}
        />
      </Page>
    </Document>
  );
}
