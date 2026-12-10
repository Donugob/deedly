import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Newsreader, Plus_Jakarta_Sans } from "next/font/google";
import { GoogleTagManager } from "@/components/analytics/google-tag-manager";
import { AppProviders } from "@/components/providers";
import { resolveAppUrl } from "@/lib/email";
import { resolveGtmId } from "@/lib/gtm";
import "./globals.css";

const newsreader = Newsreader({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-newsreader",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-plus-jakarta",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
  variable: "--font-ibm-plex-mono",
});

const appUrl = resolveAppUrl();

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: "Deedly — Fiduciary Property & Tenancy Workspace for Nigerian Legal Chambers",
    template: "%s · Deedly",
  },
  description:
    "Free, open-source (MIT) client trust accounting, serialized Naira (₦) rent receipts, Nigerian statutory Notice to Quit timelines, landlord remittances, and private document vault for legal chambers.",
  keywords: [
    "Nigerian legal chambers property management",
    "client trust accounting Nigeria",
    "RPC Rule 23 trust ledger",
    "Lagos State Tenancy Law notice to quit",
    "Recovery of Premises Nigeria software",
    "landlord remittance statement PDF",
    "property lawyer software Nigeria",
    "real estate management software Nigeria",
    "open source legal property management",
  ],
  authors: [{ name: "Deedly Contributors", url: "https://github.com/Donugob/deedly" }],
  creator: "Deedly",
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    type: "website",
    siteName: "Deedly",
    locale: "en_NG",
    title: "Deedly — Fiduciary Property & Tenancy Workspace for Nigerian Legal Chambers",
    description:
      "Client trust accounting, serialized receipts, statutory notice timelines, remittance statements, and a private document vault.",
    url: appUrl,
  },
  twitter: {
    card: "summary_large_image",
    title: "Deedly — Fiduciary Property & Tenancy Workspace",
    description:
      "Open-source fiduciary property, tenancy, statutory notice, and client trust ledger workspace for legal chambers.",
  },
};

export const viewport: Viewport = {
  themeColor: "#113A2F",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const gtmId = resolveGtmId();

  return (
    <html
      lang="en"
      className={`${newsreader.variable} ${plusJakartaSans.variable} ${ibmPlexMono.variable}`}
    >
      <body className="min-h-dvh bg-[var(--surface-canvas)] font-sans text-[var(--ink-primary)] antialiased">
        {gtmId ? <GoogleTagManager gtmId={gtmId} /> : null}
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
