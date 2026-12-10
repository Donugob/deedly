import { ImageResponse } from "next/og";

export const alt =
  "Deedly — Fiduciary Property & Tenancy Workspace for Legal Chambers";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#113A2F",
          color: "#F7F8F5",
          padding: "64px 72px",
          fontFamily: "Georgia, serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
          <svg
            width="42"
            height="42"
            viewBox="0 0 32 32"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path d="M4 4 H16 A12 12 0 0 1 25.49 8.65 H4 Z" fill="#E2BC6B" />
            <path d="M4 10.45 H26.64 A12 12 0 0 1 27.97 15.1 H4 Z" fill="#FFFFFF" />
            <path d="M4 16.9 H27.97 A12 12 0 0 1 26.64 21.55 H4 Z" fill="#FFFFFF" />
            <path d="M4 23.35 H25.49 A12 12 0 0 1 16 28 H4 Z" fill="#FFFFFF" />
          </svg>
          <span
            style={{
              fontSize: "28px",
              fontWeight: 700,
              letterSpacing: "-0.02em",
              color: "#FFFFFF",
            }}
          >
            Deedly
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              width: "84px",
              height: "3px",
              backgroundColor: "#C99A3B",
            }}
          />
          <div
            style={{
              fontSize: "54px",
              lineHeight: 1.12,
              fontWeight: 600,
              letterSpacing: "-0.02em",
              maxWidth: "960px",
              color: "#FFFFFF",
            }}
          >
            Fiduciary property &amp; tenancy workspace for legal chambers.
          </div>
          <div
            style={{
              fontSize: "23px",
              lineHeight: 1.45,
              color: "#C9D8D2",
              fontFamily: "sans-serif",
              maxWidth: "860px",
            }}
          >
            Client trust accounting, serialized receipts, statutory notice
            timelines, remittance statements, and a private document vault.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "1px solid rgba(255,255,255,0.16)",
            paddingTop: "24px",
            fontFamily: "sans-serif",
            fontSize: "18px",
            color: "#C99A3B",
          }}
        >
          <span>Open-source · Built for Nigerian legal practice</span>
          <span style={{ color: "#C9D8D2" }}>MIT License</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
