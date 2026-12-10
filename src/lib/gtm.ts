const GTM_ID_PATTERN = /^GTM-[A-Z0-9]{4,16}$/;

export const GTM_EXCLUDED_PATHS = ["/reset-password", "/verify-email"] as const;

/**
 * Returns a validated Google Tag Manager container ID (e.g. "GTM-P3BCT95J")
 * when configured, or null when analytics are disabled (default for self-hosters).
 */
export function resolveGtmId(
  raw: string | undefined = process.env.NEXT_PUBLIC_GTM_ID,
): string | null {
  const trimmed = raw?.trim();
  if (!trimmed || !GTM_ID_PATTERN.test(trimmed)) {
    return null;
  }
  return trimmed;
}

/**
 * Auth token routes must never load third-party analytics scripts so single-use
 * tokens in URLs can never leak to external trackers.
 */
export function isGtmExcludedPath(pathname: string | null | undefined): boolean {
  if (!pathname) return true;
  const normalized = pathname.trim().toLowerCase();
  return GTM_EXCLUDED_PATHS.some(
    (excluded) =>
      normalized === excluded || normalized.startsWith(`${excluded}/`),
  );
}
