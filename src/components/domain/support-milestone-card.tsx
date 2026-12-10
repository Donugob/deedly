"use client";

import { Heart, X } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { dispatchOpenSupportModal } from "./support-deedly-sheet";

/**
 * Quiet, one-time appreciation note shown at the bottom of the dashboard ONLY
 * after a chamber has completed real fiduciary work (e.g. first paid landlord
 * payout or 5+ real rent payments, excluding sample data). Permanently hides
 * once dismissed or clicked.
 */
export function SupportMilestoneCard({
  chamberId,
  eligible,
}: {
  chamberId: string;
  eligible: boolean;
}) {
  const storageKey = `deedly_support_nudge_dismissed_${chamberId}`;
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!eligible) return;
    try {
      if (window.localStorage.getItem(storageKey) !== "1") {
        setVisible(true);
      }
    } catch {
      setVisible(true);
    }
  }, [eligible, storageKey]);

  if (!eligible || !visible) return null;

  function dismissPermanently() {
    setVisible(false);
    try {
      window.localStorage.setItem(storageKey, "1");
    } catch {
      // ignore storage errors
    }
  }

  return (
    <aside
      aria-label="Support Deedly"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--accent-brass-border)]/80 bg-[var(--accent-brass-soft)]/45 px-4 py-3 text-xs text-[var(--ink-secondary)]"
    >
      <div className="flex items-start gap-2.5">
        <Heart
          size={15}
          weight="duotone"
          className="mt-0.5 shrink-0 text-[var(--accent-brass)]"
        />
        <p className="leading-relaxed">
          <strong className="font-medium text-[var(--ink-primary)]">
            Glad Deedly is saving your chamber time.
          </strong>{" "}
          It stays free and open source with no paywalls thanks to voluntary
          support from chambers like yours.
        </p>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            dismissPermanently();
            dispatchOpenSupportModal();
          }}
          className="cursor-pointer rounded-lg border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
        >
          Support Deedly
        </button>
        <button
          type="button"
          onClick={dismissPermanently}
          aria-label="Dismiss note"
          className="cursor-pointer rounded-md p-1 text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]"
        >
          <X size={14} weight="bold" />
        </button>
      </div>
    </aside>
  );
}
