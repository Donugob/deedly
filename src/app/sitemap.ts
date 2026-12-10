import type { MetadataRoute } from "next";
import { resolveAppUrl } from "@/lib/email";
import { DOC_GUIDES } from "@/lib/seo-content";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = resolveAppUrl();
  const lastModified = new Date();

  return [
    {
      url: `${baseUrl}/`,
      lastModified,
      changeFrequency: "weekly",
      priority: 1,
    },
    ...DOC_GUIDES.map((guide, index) => ({
      url: `${baseUrl}${guide.href}`,
      lastModified,
      changeFrequency: "monthly" as const,
      priority: index === 0 ? 0.9 : 0.85,
    })),
    {
      url: `${baseUrl}/privacy`,
      lastModified,
      changeFrequency: "yearly",
      priority: 0.4,
    },
    {
      url: `${baseUrl}/terms`,
      lastModified,
      changeFrequency: "yearly",
      priority: 0.4,
    },
  ];
}
