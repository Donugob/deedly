"use client";

import { usePathname } from "next/navigation";
import Script from "next/script";
import { useEffect, useRef } from "react";
import { isGtmExcludedPath } from "@/lib/gtm";

declare global {
  interface Window {
    dataLayer?: Array<Record<string, unknown>>;
  }
}

export function GoogleTagManager({ gtmId }: { gtmId: string }) {
  const pathname = usePathname();
  const excluded = isGtmExcludedPath(pathname);
  const lastTrackedPathRef = useRef<string | null>(null);

  useEffect(() => {
    if (excluded || !pathname) return;

    // Initial page load is tracked by GTM's built-in gtm.js event; only push
    // subsequent Next.js App Router SPA transitions (pathname only, never query params).
    if (lastTrackedPathRef.current === null) {
      lastTrackedPathRef.current = pathname;
      return;
    }

    if (lastTrackedPathRef.current !== pathname) {
      lastTrackedPathRef.current = pathname;
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({
        event: "page_view",
        page_path: pathname,
      });
    }
  }, [pathname, excluded]);

  if (excluded) {
    return null;
  }

  return (
    <>
      <Script
        id="deedly-gtm"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${gtmId}');`,
        }}
      />
      <noscript>
        <iframe
          src={`https://www.googletagmanager.com/ns.html?id=${gtmId}`}
          height="0"
          width="0"
          style={{ display: "none", visibility: "hidden" }}
        />
      </noscript>
    </>
  );
}
