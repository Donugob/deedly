import "@fontsource-variable/newsreader";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import type { Metadata, Viewport } from "next";
import { AppProviders } from "@/components/providers";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Deedly — Fiduciary Property & Tenancy Workspace",
    template: "%s · Deedly",
  },
  description:
    "Open-source fiduciary property, tenancy, statutory notice, and client trust ledger workspace for legal chambers.",
};

export const viewport: Viewport = {
  themeColor: "#113A2F",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[var(--surface-canvas)] font-sans text-[var(--ink-primary)] antialiased">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
