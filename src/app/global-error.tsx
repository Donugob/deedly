"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col items-center justify-center bg-[#F7F8F5] px-4 text-center text-[#0E1B17]">
        <div className="max-w-md space-y-4">
          <div className="flex items-center justify-center gap-2.5 pb-1">
            <svg
              width="26"
              height="26"
              viewBox="0 0 32 32"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <path d="M4 4 H16 A12 12 0 0 1 25.49 8.65 H4 Z" fill="#C99A3B" />
              <path d="M4 10.45 H26.64 A12 12 0 0 1 27.97 15.1 H4 Z" fill="#113A2F" />
              <path d="M4 16.9 H27.97 A12 12 0 0 1 26.64 21.55 H4 Z" fill="#113A2F" />
              <path d="M4 23.35 H25.49 A12 12 0 0 1 16 28 H4 Z" fill="#113A2F" />
            </svg>
            <span className="text-lg font-semibold tracking-tight text-[#113A2F]">
              Deedly
            </span>
          </div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#9A7228]">
            Unexpected interruption
          </p>
          <h1 className="text-2xl font-semibold">
            Something went wrong loading Deedly
          </h1>
          <p className="text-sm leading-relaxed text-[#445751]">
            Your chamber records are safely preserved. Try reloading the page or
            returning to the dashboard.
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => reset()}
              className="inline-flex h-10 cursor-pointer items-center rounded-lg bg-[#113A2F] px-4 text-sm font-medium text-white hover:bg-[#0D2E25]"
            >
              Try again
            </button>
            <a
              href="/dashboard"
              className="inline-flex h-10 items-center rounded-lg border border-[#C6CFCB] bg-white px-4 text-sm font-medium text-[#0E1B17]"
            >
              Open dashboard
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
