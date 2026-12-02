import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Deedly — Fiduciary Property & Tenancy Management",
    short_name: "Deedly",
    description:
      "Open-source fiduciary property and tenancy management workspace for legal chambers.",
    start_url: "/",
    display: "standalone",
    background_color: "#F7F8FA",
    theme_color: "#1B365D",
    icons: [],
  };
}
