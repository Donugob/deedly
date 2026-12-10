"use client";

import { WhatsappLogo } from "@phosphor-icons/react";
import { buildWhatsAppUrl } from "@/lib/whatsapp";

export function WhatsAppShareButton({
  phone,
  text,
  label = "Share via WhatsApp",
}: {
  phone: string;
  text: string;
  label?: string;
}) {
  const href = buildWhatsAppUrl(phone, text);

  async function handleClick(e: React.MouseEvent<HTMLAnchorElement>) {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        e.preventDefault();
        await navigator.share({ title: "Official Rent Receipt", text });
        return;
      } catch {
        // User cancelled or share unsupported; fall back to wa.me link
        window.open(href, "_blank", "noopener,noreferrer");
      }
    }
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={handleClick}
      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-emerald-200 bg-[var(--status-active-bg)] px-3 text-xs font-medium text-[var(--status-active-fg)] hover:bg-emerald-100"
    >
      <WhatsappLogo size={15} weight="regular" />
      <span>{label}</span>
    </a>
  );
}
