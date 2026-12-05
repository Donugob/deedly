import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { ensurePdfFontsRegistered, PDF_FONT_FAMILY } from "./fonts";
import {
  type ChamberLetterheadInfo,
  PdfFooter,
  PdfLetterhead,
} from "./letterhead";

ensurePdfFontsRegistered();

const styles = StyleSheet.create({
  page: {
    paddingTop: 36,
    paddingBottom: 56,
    paddingHorizontal: 40,
    fontFamily: PDF_FONT_FAMILY,
    fontSize: 9.5,
    color: "#0F172A",
  },
  titleBlock: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginBottom: 14,
  },
  title: {
    fontSize: 13,
    fontFamily: PDF_FONT_FAMILY,
    fontWeight: 700,
    color: "#113A2F",
    letterSpacing: 0.4,
  },
  stmtMeta: {
    textAlign: "right",
    fontSize: 8.5,
    color: "#475569",
  },
  stmtNumber: {
    fontSize: 10.5,
    fontFamily: PDF_FONT_FAMILY,
    fontWeight: 700,
    color: "#0F172A",
  },
  clientBox: {
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: "#F8FAFC",
    borderWidth: 0.75,
    borderColor: "#E2E8F0",
    padding: 10,
    marginBottom: 14,
  },
  boxCol: {
    width: "48%",
  },
  boxLabel: {
    fontSize: 7.5,
    color: "#64748B",
    marginBottom: 2,
    textTransform: "uppercase",
  },
  boxValue: {
    fontSize: 9.5,
    fontFamily: PDF_FONT_FAMILY,
    fontWeight: 700,
    color: "#0F172A",
  },
  boxSub: {
    fontSize: 8.5,
    color: "#334155",
    marginTop: 2,
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#113A2F",
    color: "#FFFFFF",
    paddingVertical: 6,
    paddingHorizontal: 8,
    fontSize: 8,
    fontFamily: PDF_FONT_FAMILY,
    fontWeight: 700,
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 0.5,
    borderBottomColor: "#E2E8F0",
    paddingVertical: 6,
    paddingHorizontal: 8,
    fontSize: 8.5,
  },
  colDate: { width: "13%" },
  colParticulars: { width: "43%" },
  colCredit: { width: "15%", textAlign: "right" },
  colDebit: { width: "15%", textAlign: "right" },
  colRef: { width: "14%", textAlign: "right" },
  summaryWrap: {
    marginTop: 14,
    marginLeft: "auto",
    width: "52%",
    borderWidth: 0.75,
    borderColor: "#CBD5E1",
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderBottomWidth: 0.5,
    borderBottomColor: "#E2E8F0",
  },
  summaryNetRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 8,
    paddingHorizontal: 10,
    backgroundColor: "#F1F5F9",
  },
  summaryLabel: {
    fontSize: 9,
    color: "#334155",
  },
  summaryValue: {
    fontSize: 9.5,
    fontFamily: PDF_FONT_FAMILY,
    fontWeight: 700,
    color: "#0F172A",
  },
  netLabel: {
    fontSize: 10,
    fontFamily: PDF_FONT_FAMILY,
    fontWeight: 700,
    color: "#113A2F",
  },
  netValue: {
    fontSize: 11,
    fontFamily: PDF_FONT_FAMILY,
    fontWeight: 700,
    color: "#113A2F",
  },
  wordsBox: {
    marginTop: 12,
    padding: 8,
    backgroundColor: "#F8FAFC",
    borderLeftWidth: 2,
    borderLeftColor: "#113A2F",
    fontSize: 8.5,
    color: "#334155",
  },
  sigRow: {
    marginTop: 28,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  sigCol: {
    width: "44%",
  },
  sigLine: {
    borderBottomWidth: 0.75,
    borderBottomColor: "#94A3B8",
    height: 24,
    marginBottom: 4,
  },
  sigText: {
    fontSize: 8.5,
    color: "#475569",
  },
});

export interface RemittanceStatementItem {
  date: string;
  propertyTitle: string;
  unitLabel: string | null;
  entryType: string;
  description: string;
  reference: string | null;
  creditFormatted: string;
  debitFormatted: string;
}

export interface RemittanceStatementPdfProps {
  chamber: ChamberLetterheadInfo;
  statementNumber: string;
  status: string;
  issueDate: string;
  paidDate?: string | null;
  bankReference?: string | null;
  clientName: string;
  clientAddress?: string | null;
  clientBankName?: string | null;
  clientAccountNumber?: string | null;
  clientAccountName?: string | null;
  grossCollectedFormatted: string;
  totalDeductionsFormatted: string;
  netPayoutFormatted: string;
  netPayoutInWords: string;
  preparedByName: string;
  approvedByName?: string | null;
  notes?: string | null;
  items: RemittanceStatementItem[];
}

export function RemittanceStatementDocument(props: RemittanceStatementPdfProps) {
  ensurePdfFontsRegistered();
  return (
    <Document
      title={`Remittance Statement ${props.statementNumber}`}
      author={props.chamber.name}
    >
      <Page size="A4" style={styles.page}>
        <PdfLetterhead chamber={props.chamber} />

        <View style={styles.titleBlock}>
          <View>
            <Text style={styles.title}>CLIENT REMITTANCE STATEMENT</Text>
            <Text style={{ fontSize: 8.5, color: "#475569", marginTop: 2 }}>
              Fiduciary Trust Account Settlement ({props.status})
            </Text>
          </View>
          <View style={styles.stmtMeta}>
            <Text style={styles.stmtNumber}>{props.statementNumber}</Text>
            <Text>Statement Date: {props.issueDate}</Text>
            {props.paidDate ? <Text>Paid Date: {props.paidDate}</Text> : null}
            {props.bankReference ? (
              <Text>Transfer Ref: {props.bankReference}</Text>
            ) : null}
          </View>
        </View>

        <View style={styles.clientBox}>
          <View style={styles.boxCol}>
            <Text style={styles.boxLabel}>Client / Landlord</Text>
            <Text style={styles.boxValue}>{props.clientName}</Text>
            {props.clientAddress ? (
              <Text style={styles.boxSub}>{props.clientAddress}</Text>
            ) : null}
          </View>
          <View style={styles.boxCol}>
            <Text style={styles.boxLabel}>Settlement Bank Account</Text>
            <Text style={styles.boxValue}>
              {props.clientBankName || "Not recorded"}
            </Text>
            <Text style={styles.boxSub}>
              {props.clientAccountNumber
                ? `${props.clientAccountNumber} — ${props.clientAccountName || props.clientName}`
                : "Update client bank details in Deedly"}
            </Text>
          </View>
        </View>

        {/* 3-Column Fiduciary Accounting Schedule */}
        <View style={styles.tableHeader}>
          <Text style={styles.colDate}>Date</Text>
          <Text style={styles.colParticulars}>Property &amp; Particulars</Text>
          <Text style={styles.colCredit}>Collected (+)</Text>
          <Text style={styles.colDebit}>Deductions (-)</Text>
          <Text style={styles.colRef}>Ref</Text>
        </View>

        {props.items.map((item, idx) => (
          <View key={`${item.date}-${idx}`} style={styles.tableRow}>
            <Text style={styles.colDate}>{item.date}</Text>
            <View style={styles.colParticulars}>
              <Text style={{ fontFamily: PDF_FONT_FAMILY, fontWeight: 700, color: "#0F172A" }}>
                {item.propertyTitle}
                {item.unitLabel ? ` — ${item.unitLabel}` : ""}
              </Text>
              <Text style={{ color: "#475569", marginTop: 1 }}>
                {item.description}
              </Text>
            </View>
            <Text style={styles.colCredit}>{item.creditFormatted}</Text>
            <Text style={styles.colDebit}>{item.debitFormatted}</Text>
            <Text style={styles.colRef}>{item.reference || "—"}</Text>
          </View>
        ))}

        {/* Reconciliation Summary */}
        <View style={styles.summaryWrap}>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Gross Rent Collected</Text>
            <Text style={styles.summaryValue}>
              {props.grossCollectedFormatted}
            </Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>
              Less: Fees &amp; Authorized Expenses
            </Text>
            <Text style={styles.summaryValue}>
              ({props.totalDeductionsFormatted})
            </Text>
          </View>
          <View style={styles.summaryNetRow}>
            <Text style={styles.netLabel}>NET REMITTANCE PAYABLE</Text>
            <Text style={styles.netValue}>{props.netPayoutFormatted}</Text>
          </View>
        </View>

        <View style={styles.wordsBox}>
          <Text>
            <Text style={{ fontFamily: PDF_FONT_FAMILY, fontWeight: 700 }}>Amount in words: </Text>
            {props.netPayoutInWords}
          </Text>
          {props.notes ? (
            <Text style={{ marginTop: 4 }}>
              <Text style={{ fontFamily: PDF_FONT_FAMILY, fontWeight: 700 }}>Notes: </Text>
              {props.notes}
            </Text>
          ) : null}
        </View>

        <View style={styles.sigRow}>
          <View style={styles.sigCol}>
            <View style={styles.sigLine} />
            <Text style={styles.sigText}>Prepared by: {props.preparedByName}</Text>
          </View>
          <View style={styles.sigCol}>
            <View style={styles.sigLine} />
            <Text style={styles.sigText}>
              Approved by: {props.approvedByName || "Pending Principal / Accountant Approval"}
            </Text>
          </View>
        </View>

        <PdfFooter
          chamber={props.chamber}
          documentRef={props.statementNumber}
        />
      </Page>
    </Document>
  );
}
