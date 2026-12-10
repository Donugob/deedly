import { describe, expect, it } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { buildLlmsFullTxt, buildLlmsTxt, DOC_GUIDES } from "@/lib/seo-content";

describe("SEO & GEO metadata, robots, sitemap, and llms.txt", () => {
  it("builds valid llms.txt and llms-full.txt Markdown referencing all docs and Nigerian legal context", () => {
    const appUrl = "https://example.com";
    const summary = buildLlmsTxt(appUrl);
    const full = buildLlmsFullTxt(appUrl);

    expect(summary).toContain("# Deedly");
    expect(summary).toContain("RPC Rule 23");
    expect(summary).toContain("Lagos State Tenancy Law 2011");
    expect(summary).toContain("MIT License");
    expect(summary).toContain(`${appUrl}/llms-full.txt`);

    for (const guide of DOC_GUIDES) {
      expect(summary).toContain(`${appUrl}${guide.href}`);
      expect(full).toContain(`${appUrl}${guide.href}`);
    }

    expect(full).toContain("Frequently Asked Questions");
    expect(full).not.toContain("LANDLORD_TRUST");
    expect(full).not.toContain("NOTICE_TO_QUIT");
  });

  it("robots() allows search & AI crawlers on public routes and disallows private workspace paths", () => {
    const config = robots();
    expect(config.sitemap).toMatch(/\/sitemap\.xml$/);
    const rules = Array.isArray(config.rules) ? config.rules : [config.rules];
    expect(rules.length).toBeGreaterThanOrEqual(2);

    const aiRule = rules.find(
      (r) => Array.isArray(r.userAgent) && r.userAgent.includes("GPTBot"),
    );
    expect(aiRule).toBeTruthy();
    expect(aiRule?.disallow).toContain("/dashboard");
    expect(aiRule?.disallow).toContain("/api/");
  });

  it("sitemap() includes homepage, all 5 /docs guides, /privacy, and /terms", () => {
    const entries = sitemap();
    const urls = entries.map((e) => e.url);

    expect(urls.some((u) => u.endsWith("/"))).toBe(true);
    for (const guide of DOC_GUIDES) {
      expect(urls.some((u) => u.endsWith(guide.href))).toBe(true);
    }
    expect(urls.some((u) => u.endsWith("/privacy"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/terms"))).toBe(true);
  });
});
