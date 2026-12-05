import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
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
}

function getNoticeHeading(type: StatutoryNoticePdfProps["noticeType"]): string {
  switch (type) {
    case "NOTICE_TO_QUIT":
      return "STATUTORY NOTICE TO QUIT";
    case "SEVEN_DAY_INTENTION":
      return "NOTICE TO TENANT OF OWNER'S INTENTION TO APPLY TO RECOVER POSSESSION";
    case "RENEWAL_DEMAND":
      return "FORMAL RENT RENEWAL & DEMAND NOTICE";
  }
}

export function StatutoryNoticeDocument(props: StatutoryNoticePdfProps) {
  ensurePdfFontsRegistered();
  const heading = getNoticeHeading(props.noticeType);
  const premises = `${props.unitLabel}, ${props.propertyTitle}, situate at ${props.propertyAddress}`;

  return (
    <Document title={`${heading} — ${props.tenantName}`} author={props.chamber.name}>
      <Page size="A4" style={styles.page}>
        <PdfLetterhead chamber={props.chamber} />

        {!props.counselVerified && props.noticeType !== "RENEWAL_DEMAND" ? (
          <View style={styles.watermarkBanner}>
            <Text>
              DRAFT — PENDING COUNSEL VERIFICATION. DO NOT SERVE UNTIL STATUTORY DATES ARE CONFIRMED BY COUNSEL.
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

        {props.noticeType === "NOTICE_TO_QUIT" ? (
          <>
            <Text style={styles.paragraph}>
              WE, {props.chamber.name}, acting as Solicitors and Authorized Agents to{" "}
              {props.landlordName} (hereinafter referred to as &ldquo;the Landlord&rdquo;),
              hereby give you formal notice to quit and deliver up quiet and peaceable
              possession of all that demised premises known as {premises}, which you hold of
              the Landlord as a {props.tenancyType.toLowerCase().replaceAll("_", " ")} tenant,
              on or before the {props.expiresDate}.
            </Text>
            <Text style={styles.paragraph}>
              TAKE NOTICE that upon the expiration of this notice on {props.expiresDate},
              your tenancy of the said premises shall determine absolutely, and you are
              required to hand over all keys and settle all outstanding utility and service
              obligations accrued up to the date of yielding up possession.
            </Text>
            <Text style={styles.paragraph}>
              This notice is issued pursuant to the applicable Tenancy and Recovery of
              Premises Laws of {props.jurisdictionState} and the express instructions of our
              Client.
            </Text>
          </>
        ) : props.noticeType === "SEVEN_DAY_INTENTION" ? (
          <>
            <Text style={styles.paragraph}>
              WE, {props.chamber.name}, as Solicitors to {props.landlordName} (&ldquo;the
              Owner&rdquo;), do hereby give you notice that unless peaceable possession of
              the premises known as {premises}, which were held of the Owner and which
              tenancy has duly expired or been determined, is given to the Owner on or before
              the expiration of seven (7) clear days from the service of this notice (on or
              before {props.expiresDate}), we shall on behalf of the Owner apply to a Court
              of competent jurisdiction in {props.jurisdictionState} to issue a summons to
              recover possession of the said premises and mesne profits.
            </Text>
            <Text style={styles.paragraph}>
              TAKE FURTHER NOTICE that you are advised to yield up vacant possession on or
              before {props.expiresDate} to avoid litigation costs and statutory mesne
              profits.
            </Text>
          </>
        ) : (
          <>
            <Text style={styles.paragraph}>
              We write as Solicitors and Managing Agents to {props.landlordName} in respect
              of your tenancy of {premises}. Our records indicate that your current rent
              cycle expires on {props.expiresDate}.
            </Text>
            <Text style={styles.paragraph}>
              Should you intend to renew your tenancy for the next term, kindly remit the
              agreed rent of {props.agreedRentFormatted} into our Client Trust Account on or
              before {props.expiresDate} and forward evidence of payment for immediate
              issuance of an official chamber receipt.
            </Text>
          </>
        )}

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
