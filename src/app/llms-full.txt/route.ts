import { resolveAppUrl } from "@/lib/email";
import { buildLlmsFullTxt } from "@/lib/seo-content";

export const dynamic = "force-static";

export function GET() {
  const content = buildLlmsFullTxt(resolveAppUrl());
  return new Response(content, {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
