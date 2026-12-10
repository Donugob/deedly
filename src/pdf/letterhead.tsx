import { Image, StyleSheet, Text, View } from "@react-pdf/renderer";
import { ensurePdfFontsRegistered, PDF_FONT_FAMILY } from "./fonts";

ensurePdfFontsRegistered();

const styles = StyleSheet.create({
  header: {
    borderBottomWidth: 1.5,
    borderBottomColor: "#113A2F",
    paddingBottom: 10,
    marginBottom: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  logo: {
    width: 48,
    height: 48,
    objectFit: "contain",
  },
  headerText: {
    flex: 1,
  },
  brassRule: {
    height: 1,
    backgroundColor: "#9A7228",
    marginBottom: 16,
  },
  firmName: {
    fontFamily: PDF_FONT_FAMILY,
    fontSize: 16,
    fontWeight: 700,
    color: "#113A2F",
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
  logoUrl?: string | null;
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

  const hasValidLogo =
    typeof chamber.logoUrl === "string" &&
    (chamber.logoUrl.startsWith("data:image/png;base64,") ||
      chamber.logoUrl.startsWith("data:image/jpeg;base64,"));

  return (
    <View>
      <View style={styles.header}>
        {hasValidLogo ? (
          // eslint-disable-next-line jsx-a11y/alt-text
          <Image src={chamber.logoUrl!} style={styles.logo} />
        ) : null}
        <View style={styles.headerText}>
          <Text style={styles.firmName}>{chamber.name}</Text>
          {chamber.letterheadHeader ? (
            <Text style={styles.subHeader}>{chamber.letterheadHeader}</Text>
          ) : null}
          <Text style={styles.contactLine}>{contactParts.join("  |  ")}</Text>
        </View>
      </View>
      <View style={styles.brassRule} />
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
