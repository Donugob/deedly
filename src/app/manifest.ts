import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Deedly — Fiduciary Property & Tenancy Workspace",
    short_name: "Deedly",
    description:
      "Open-source fiduciary property, tenancy, statutory notice, and client trust ledger workspace for legal chambers.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#F6F7F5",
    theme_color: "#113A2F",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
