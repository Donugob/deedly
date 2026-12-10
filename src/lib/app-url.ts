/**
 * Zero-dependency, isomorphic URL helpers safe for both Server and Client Components.
 */

/**
 * Resolves the canonical public application URL for server-side links,
 * emails, metadata, sitemaps, and payment callbacks.
 * Mirrors auth.ts so Vercel deployments never emit localhost URLs.
 */
export function resolveAppUrl(): string {
  const isVercel = Boolean(process.env.VERCEL);

  const publicUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (publicUrl && !(isVercel && publicUrl.includes("localhost"))) {
    return publicUrl.replace(/\/$/, "");
  }

  const authUrl = process.env.BETTER_AUTH_URL?.trim();
  if (authUrl && !(isVercel && authUrl.includes("localhost"))) {
    return authUrl.replace(/\/$/, "");
  }

  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProd) {
    return `https://${vercelProd.replace(/^https?:\/\//, "").replace(/\/$/, "")}`;
  }

  const vercelPreview = process.env.VERCEL_URL?.trim();
  if (vercelPreview) {
    return `https://${vercelPreview.replace(/^https?:\/\//, "").replace(/\/$/, "")}`;
  }

  return "http://localhost:3000";
}

/**
 * Client-safe helper returning the configured NEXT_PUBLIC_APP_URL (without
 * trailing slash) or an empty string if unset. Never returns a hardcoded domain.
 */
export function resolvePublicAppUrl(): string {
  const publicUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!publicUrl) {
    return "";
  }
  return publicUrl.replace(/\/$/, "");
}

/**
 * Resolves the outbound email `From` header.
 * Uses EMAIL_FROM when configured; otherwise derives the domain dynamically
 * from resolveAppUrl() instead of hardcoding a domain.
 */
export function resolveDefaultEmailFrom(): string {
  const configured = process.env.EMAIL_FROM?.trim();
  if (configured) {
    return configured;
  }

  try {
    const hostname = new URL(resolveAppUrl()).hostname.replace(/^www\./i, "");
    if (hostname) {
      return `Deedly <notifications@${hostname}>`;
    }
  } catch {
    // Fall through to localhost fallback if URL is malformed.
  }

  return "Deedly <notifications@localhost>";
}
