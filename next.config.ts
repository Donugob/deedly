import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";
const gtmEnabled = /^GTM-[A-Z0-9]{4,16}$/.test(
  (process.env.NEXT_PUBLIC_GTM_ID ?? "").trim(),
);

const scriptSrc = [
  "'self'",
  "'unsafe-inline'",
  ...(isProd ? [] : ["'unsafe-eval'"]),
  ...(gtmEnabled ? ["https://www.googletagmanager.com"] : []),
].join(" ");

const imgSrc = [
  "'self'",
  "data:",
  "blob:",
  "https://ik.imagekit.io",
  ...(gtmEnabled
    ? [
        "https://www.googletagmanager.com",
        "https://www.google-analytics.com",
        "https://*.google-analytics.com",
      ]
    : []),
].join(" ");

const connectSrc = [
  "'self'",
  "https://upload.imagekit.io",
  "https://ik.imagekit.io",
  ...(gtmEnabled
    ? [
        "https://www.googletagmanager.com",
        "https://www.google-analytics.com",
        "https://*.google-analytics.com",
        "https://*.analytics.google.com",
      ]
    : []),
].join(" ");

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  ...(isProd
    ? [
        {
          key: "Strict-Transport-Security",
          value: "max-age=63072000; includeSubDomains; preload",
        },
      ]
    : []),
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      `script-src ${scriptSrc}`,
      "style-src 'self' 'unsafe-inline'",
      `img-src ${imgSrc}`,
      "font-src 'self' data:",
      `connect-src ${connectSrc}`,
      ...(gtmEnabled
        ? ["frame-src https://www.googletagmanager.com"]
        : []),
      "object-src 'none'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  serverExternalPackages: ["@react-pdf/renderer", "imagekit"],
  outputFileTracingIncludes: {
    "/api/receipts/[entryId]/pdf": ["./src/pdf/fonts/**/*"],
    "/api/remittances/[remittanceId]/pdf": ["./src/pdf/fonts/**/*"],
    "/api/notices/[noticeId]/pdf": ["./src/pdf/fonts/**/*"],
  },
  experimental: {
    optimizePackageImports: ["@phosphor-icons/react"],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
      {
        source: "/(reset-password|verify-email)",
        headers: [
          {
            key: "Cache-Control",
            value: "private, no-store, max-age=0",
          },
        ],
      },
    ];
  },
};

const hasSentryConfig = Boolean(
  process.env.SENTRY_AUTH_TOKEN ||
    process.env.SENTRY_DSN ||
    process.env.NEXT_PUBLIC_SENTRY_DSN
);

export default hasSentryConfig
  ? withSentryConfig(nextConfig, {
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT,
      silent: !process.env.CI,
      widenClientFileUpload: true,
      tunnelRoute: "/monitoring",
    })
  : nextConfig;
