import path from "node:path";
import { Font } from "@react-pdf/renderer";

export const PDF_FONT_FAMILY = "DeedlySans";

let registered = false;

/**
 * Registers static Noto Sans TTF fonts (SIL OFL 1.1) with @react-pdf/renderer
 * so Unicode U+20A6 (₦ Naira), £, €, $, and Nigerian diacritics render crisply
 * in all generated receipts, remittance statements, and statutory notices.
 */
export function ensurePdfFontsRegistered() {
  if (registered) return;
  const fontsDir = path.join(process.cwd(), "src", "pdf", "fonts");
  Font.register({
    family: PDF_FONT_FAMILY,
    fonts: [
      {
        src: path.join(fontsDir, "NotoSans-Regular.ttf"),
        fontWeight: 400,
      },
      {
        src: path.join(fontsDir, "NotoSans-Bold.ttf"),
        fontWeight: 700,
      },
    ],
  });
  registered = true;
}
