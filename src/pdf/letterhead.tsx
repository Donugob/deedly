import { StyleSheet, Text, View } from "@react-pdf/renderer";

const styles = StyleSheet.create({
  header: {
    borderBottomWidth: 1.5,
    borderBottomColor: "#1B365D",
    paddingBottom: 12,
    marginBottom: 18,
  },
  firmName: {
    fontSize: 16,
    fontWeight: 700,
    color: "#1B365D",
    letterSpacing: 0.3,
  },
  subHeader: {
    fontSize: 9,
    color: "#475569",
    marginTop: 3,
  },
  contactLine: {
    fontSize: 8.5,
    color: "#64748B",
    marginTop: 4,
  },
  footer: {
    position: "absolute",
    bottom: 28,
    left: 40,
    right: 40,
    borderTopWidth: 0.75,
    borderTopColor: "#CBD5E1",
    paddingTop: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 8,
    color: "#64748B",
  },
});

export interface ChamberLetterheadInfo {
  name: string;
  rcNumber?: string | null;
  letterheadHeader?: string | null;
  letterheadFooter?: string | null;
  address?: string | null;
  phone?: string | null;
  email: string;
}

export function PdfLetterhead({ chamber }: { chamber: ChamberLetterheadInfo }) {
  const contactParts = [
    chamber.address,
    chamber.phone,
    chamber.email,
    chamber.rcNumber ? `RC/BN: ${chamber.rcNumber}` : null,
  ].filter(Boolean);

  return (
    <View style={styles.header}>
      <Text style={styles.firmName}>{chamber.name}</Text>
      {chamber.letterheadHeader ? (
        <Text style={styles.subHeader}>{chamber.letterheadHeader}</Text>
      ) : null}
      <Text style={styles.contactLine}>{contactParts.join("  |  ")}</Text>
    </View>
  );
}

export function PdfFooter({
  chamber,
  documentRef,
}: {
  chamber: ChamberLetterheadInfo;
  documentRef: string;
}) {
  return (
    <View style={styles.footer} fixed>
      <Text>{chamber.letterheadFooter || chamber.name}</Text>
      <Text>Ref: {documentRef}</Text>
    </View>
  );
}
