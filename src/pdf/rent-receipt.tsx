import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { ensurePdfFontsRegistered, PDF_FONT_FAMILY } from "./fonts";
import { PdfFooter, PdfLetterhead, type ChamberLetterheadInfo } from "./letterhead";

ensurePdfFontsRegistered();

const styles = StyleSheet.create({
  page: {
    paddingTop: 36,
    paddingBottom: 64,
    paddingHorizontal: 40,
    fontFamily: PDF_FONT_FAMILY,
    fontSize: 10,
    color: "#0F172A",
    backgroundColor: "#FFFFFF",
  },
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginBottom: 16,
  },
  docTitle: {
    fontSize: 14,
    fontWeight: 700,
    color: "#0F172A",
  },
  receiptBadge: {
    borderWidth: 1,
    borderColor: "#113A2F",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 3,
  },
  receiptNo: {
    fontSize: 10,
    fontWeight: 700,
    color: "#113A2F",
  },
  table: {
    borderWidth: 0.75,
    borderColor: "#CBD5E1",
    borderRadius: 3,
    marginBottom: 16,
  },
  row: {
    flexDirection: "row",
    borderBottomWidth: 0.75,
    borderBottomColor: "#E2E8F0",
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  lastRow: {
    borderBottomWidth: 0,
  },
  label: {
    width: "34%",
    fontSize: 9,
    color: "#475569",
    fontWeight: 700,
  },
  value: {
    width: "66%",
    fontSize: 9.5,
    color: "#0F172A",
  },
  amountBox: {
    backgroundColor: "#F7F8FA",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 3,
    padding: 14,
    marginBottom: 22,
  },
  amountLabel: {
    fontSize: 8.5,
    color: "#475569",
    marginBottom: 4,
  },
  amountFigure: {
    fontSize: 18,
    fontWeight: 700,
    color: "#113A2F",
  },
  amountWords: {
    fontSize: 9,
    color: "#334155",
    marginTop: 4,
  },
  signatureRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 28,
  },
  sigBlock: {
    width: "44%",
  },
  sigLine: {
    borderBottomWidth: 0.75,
    borderBottomColor: "#64748B",
    marginBottom: 6,
    height: 28,
  },
  sigCaption: {
    fontSize: 8.5,
    color: "#475569",
  },
});

export interface RentReceiptPdfProps {
  chamber: ChamberLetterheadInfo;
  receiptNumber: string;
  transactionDate: string;
  tenantName: string;
  landlordName: string;
  propertyTitle: string;
  propertyAddress: string;
  unitLabel: string;
  periodStart?: string | null;
  periodEnd?: string | null;
  paymentMethod?: string | null;
  bankReference?: string | null;
  amountFormatted: string;
  amountInWords: string;
  description: string;
  recordedByName: string;
}

export function RentReceiptDocument(props: RentReceiptPdfProps) {
  ensurePdfFontsRegistered();
  const periodText =
    props.periodStart && props.periodEnd
      ? `${props.periodStart} to ${props.periodEnd}`
      : "As agreed";

  return (
    <Document
      title={`Rent Receipt ${props.receiptNumber}`}
      author={props.chamber.name}
    >
      <Page size="A4" style={styles.page}>
        <PdfLetterhead chamber={props.chamber} />

        <View style={styles.titleRow}>
          <View>
            <Text style={styles.docTitle}>Official Rent Receipt</Text>
            <Text style={{ fontSize: 9, color: "#475569", marginTop: 2 }}>
              Date issued: {props.transactionDate}
            </Text>
          </View>
          <View style={styles.receiptBadge}>
            <Text style={styles.receiptNo}>{props.receiptNumber}</Text>
          </View>
        </View>

        <View style={styles.amountBox}>
          <Text style={styles.amountLabel}>Sum received</Text>
          <Text style={styles.amountFigure}>{props.amountFormatted}</Text>
          <Text style={styles.amountWords}>{props.amountInWords}</Text>
        </View>

        <View style={styles.table}>
          <View style={styles.row}>
            <Text style={styles.label}>Received from (Tenant)</Text>
            <Text style={styles.value}>{props.tenantName}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>On behalf of (Landlord)</Text>
            <Text style={styles.value}>{props.landlordName}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Demised premises</Text>
            <Text style={styles.value}>
              {props.unitLabel}, {props.propertyTitle} ({props.propertyAddress})
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Rent period covered</Text>
            <Text style={styles.value}>{periodText}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Payment method</Text>
            <Text style={styles.value}>
              {(props.paymentMethod || "Bank Transfer").replaceAll("_", " ")}
              {props.bankReference ? ` — Ref: ${props.bankReference}` : ""}
            </Text>
          </View>
          <View style={[styles.row, styles.lastRow]}>
            <Text style={styles.label}>Narration</Text>
            <Text style={styles.value}>{props.description}</Text>
          </View>
        </View>

        <View style={styles.signatureRow}>
          <View style={styles.sigBlock}>
            <View style={styles.sigLine} />
            <Text style={styles.sigCaption}>
              Recorded by: {props.recordedByName}
            </Text>
          </View>
          <View style={styles.sigBlock}>
            <View style={styles.sigLine} />
            <Text style={styles.sigCaption}>
              For: {props.chamber.name}
            </Text>
          </View>
        </View>

        <PdfFooter chamber={props.chamber} documentRef={props.receiptNumber} />
      </Page>
    </Document>
  );
}
