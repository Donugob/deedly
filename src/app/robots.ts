import type { MetadataRoute } from "next";
import { resolveAppUrl } from "@/lib/email";

const PRIVATE_PATHS = [
  "/api/",
  "/dashboard",
  "/clients",
  "/properties",
  "/tenancies",
  "/ledger",
  "/notices",
  "/remittances",
  "/vault",
  "/settings",
  "/onboarding",
  "/verify-email",
  "/reset-password",
  "/forgot-password",
  "/access-revoked",
  "/support/thank-you",
];

export default function robots(): MetadataRoute.Robots {
  const baseUrl = resolveAppUrl();

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/docs", "/privacy", "/terms", "/llms.txt", "/llms-full.txt"],
        disallow: PRIVATE_PATHS,
      },
      {
        userAgent: [
          "GPTBot",
          "OAI-SearchBot",
          "ClaudeBot",
          "PerplexityBot",
          "Google-Extended",
        ],
        allow: ["/", "/docs", "/privacy", "/terms", "/llms.txt", "/llms-full.txt"],
        disallow: PRIVATE_PATHS,
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}
