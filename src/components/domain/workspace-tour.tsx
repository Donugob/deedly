"use client";

import {
  ArrowLeft,
  ArrowRight,
  Bank,
  Buildings,
  Check,
  Compass,
  FolderLock,
  Gavel,
  Key,
  MagnifyingGlass,
  Plus,
  Receipt,
  ShieldCheck,
  UsersThree,
  X,
} from "@phosphor-icons/react";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { formatRole } from "@/lib/labels";
import type { ChamberRole } from "@/lib/rbac";
import {
  DESKTOP_SPOTLIGHT_STOPS,
  getTourSlidesForRole,
  type TourVisualKind,
} from "@/lib/workspace-tour-steps";
import { completeOnboardingTourAction } from "@/modules/account/actions";

function TourVisual({
  kind,
  roleLabel,
  chamberName,
}: {
  kind: TourVisualKind;
  roleLabel: string;
  chamberName: string;
}) {
  if (kind === "welcome") {
    return (
      <div className="rounded-xl border border-[var(--accent-brass-border)] bg-[var(--accent-chambers)] px-4 py-4 text-white">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#E2BC6B]">
            Active chamber
          </span>
          <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-white">
            {roleLabel}
          </span>
        </div>
        <p className="mt-2 font-display text-lg font-semibold leading-snug text-white">
          {chamberName}
        </p>
        <div className="mt-3 h-px bg-[#C99A3B]/70" />
        <p className="mt-2.5 text-xs text-emerald-100/80">
          Trust-isolated accounting · Nigerian statutory notices · Private vault
        </p>
      </div>
    );
  }

  if (kind === "portfolio") {
    const chain = [
      { label: "Landlord", icon: UsersThree },
      { label: "Property", icon: Buildings },
      { label: "Tenant", icon: Key },
      { label: "Payments", icon: Receipt },
    ];
    return (
      <div className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3.5 sm:grid-cols-4">
        {chain.map((step, i) => {
          const Icon = step.icon;
          return (
            <div
              key={step.label}
              className="flex flex-col items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-ledger)] px-2 py-2.5 text-center"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--accent-chambers-soft)] text-[var(--accent-chambers)]">
                <Icon size={15} weight="regular" />
              </span>
              <span className="mt-1.5 text-[11px] font-semibold text-[var(--ink-primary)]">
                {i + 1}. {step.label}
              </span>
            </div>
          );
        })}
      </div>
    );
  }

  if (kind === "money") {
    const buckets = [
      { name: "Landlord trust", note: "Net rent owed to owner" },
      { name: "Chamber fees", note: "Commission auto-split" },
      { name: "Service charge", note: "Diesel, security & upkeep" },
      { name: "Caution deposit", note: "Held & settled on exit" },
    ];
    return (
      <div className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3.5">
        {buckets.map((b) => (
          <div
            key={b.name}
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-ledger)] px-3 py-2.5"
          >
            <p className="text-xs font-semibold text-[var(--accent-chambers)]">
              {b.name}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--ink-secondary)]">
              {b.note}
            </p>
          </div>
        ))}
      </div>
    );
  }

  if (kind === "role-finance") {
    return (
      <div className="flex flex-col gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-chambers-soft)] text-[var(--accent-chambers)]">
            <Bank size={17} weight="regular" />
          </span>
          <div>
            <p className="text-xs font-semibold text-[var(--ink-primary)]">
              3-Step Landlord Settlement
            </p>
            <p className="text-[11px] text-[var(--ink-secondary)]">
              Draft → Approve → Paid out (PDF + CSV ready)
            </p>
          </div>
        </div>
        <Badge tone="active">Audit-ready</Badge>
      </div>
    );
  }

  if (kind === "role-legal") {
    return (
      <div className="grid grid-cols-1 gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3.5 sm:grid-cols-2">
        <div className="flex items-start gap-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-3">
          <Gavel
            size={17}
            weight="regular"
            className="mt-0.5 shrink-0 text-[var(--accent-chambers)]"
          />
          <div>
            <p className="text-xs font-semibold text-[var(--ink-primary)]">
              Statutory Notices
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--ink-secondary)]">
              Draft → Counsel Verify → Serve
            </p>
          </div>
        </div>
        <div className="flex items-start gap-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-3">
          <FolderLock
            size={17}
            weight="regular"
            className="mt-0.5 shrink-0 text-[var(--accent-brass)]"
          />
          <div>
            <p className="text-xs font-semibold text-[var(--ink-primary)]">
              Private Vault
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--ink-secondary)]">
              Encrypted files · 90s signed links
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3.5 sm:grid-cols-3">
      <div className="flex items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-ledger)] px-3 py-2.5">
        <Plus size={15} weight="bold" className="text-[var(--accent-chambers)]" />
        <span className="text-xs font-semibold text-[var(--ink-primary)]">
          Quick action
        </span>
      </div>
      <div className="flex items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-ledger)] px-3 py-2.5">
        <MagnifyingGlass
          size={15}
          weight="regular"
          className="text-[var(--accent-chambers)]"
        />
        <span className="text-xs font-semibold text-[var(--ink-primary)]">
          Search
        </span>
      </div>
      <div className="flex items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-ledger)] px-3 py-2.5">
        <ShieldCheck
          size={15}
          weight="regular"
          className="text-[var(--accent-brass)]"
        />
        <span className="text-xs font-semibold text-[var(--ink-primary)]">
          2FA Security
        </span>
      </div>
    </div>
  );
}

export function WorkspaceTour({
  userId,
  userName,
  chamberName,
  chamberCount,
  role,
  initialCompleted,
  externalOpen,
  onExternalOpenChange,
}: {
  userId: string;
  userName: string;
  chamberName: string;
  chamberCount: number;
  role: ChamberRole;
  initialCompleted: boolean;
  externalOpen: boolean;
  onExternalOpenChange: (open: boolean) => void;
}) {
  const pathname = usePathname();
  const storageKey = `deedly_tour_done_${userId}`;

  const slides = useMemo(
    () =>
      getTourSlidesForRole({
        role,
        userName,
        chamberName,
        chamberCount,
      }),
    [role, userName, chamberName, chamberCount],
  );

  const [sheetOpen, setSheetOpen] = useState(false);
  const [slideIndex, setSlideIndex] = useState(0);
  const [spotlightStops, setSpotlightStops] = useState(DESKTOP_SPOTLIGHT_STOPS);
  const [spotlightIndex, setSpotlightIndex] = useState<number | null>(null);
  const [spotlightRect, setSpotlightRect] = useState<DOMRect | null>(null);
  const [isDesktop, setIsDesktop] = useState(false);

  // Track viewport width for desktop-only spotlight option
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  // Auto-open on first login to /dashboard
  useEffect(() => {
    if (initialCompleted || pathname !== "/dashboard") return;
    try {
      if (window.localStorage.getItem(storageKey) === "1") return;
    } catch {
      // ignore storage errors
    }
    const timer = window.setTimeout(() => {
      setSlideIndex(0);
      setSheetOpen(true);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [initialCompleted, pathname, storageKey]);

  // Sync external replay trigger
  useEffect(() => {
    if (externalOpen) {
      setSpotlightIndex(null);
      setSlideIndex(0);
      setSheetOpen(true);
    }
  }, [externalOpen]);

  const markCompleted = useCallback(() => {
    try {
      window.localStorage.setItem(storageKey, "1");
    } catch {
      // ignore
    }
    if (!initialCompleted) {
      void completeOnboardingTourAction();
    }
  }, [initialCompleted, storageKey]);

  const handleCloseSheet = useCallback(() => {
    setSheetOpen(false);
    onExternalOpenChange(false);
    markCompleted();
  }, [markCompleted, onExternalOpenChange]);

  const handleStartSpotlight = useCallback(() => {
    setSheetOpen(false);
    onExternalOpenChange(false);
    markCompleted();
    const available = DESKTOP_SPOTLIGHT_STOPS.filter((s) =>
      Boolean(document.querySelector(s.selector)),
    );
    if (available.length === 0) return;
    setSpotlightStops(available);
    setSpotlightIndex(0);
  }, [markCompleted, onExternalOpenChange]);

  // Keyboard navigation while slide deck is open
  useEffect(() => {
    if (!sheetOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") {
        setSlideIndex((i) => Math.min(slides.length - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        setSlideIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheetOpen, slides.length]);

  // Measure target element for Desktop Spotlight mode
  useEffect(() => {
    if (spotlightIndex === null) {
      setSpotlightRect(null);
      return;
    }
    const stop = spotlightStops[spotlightIndex];
    if (!stop) {
      setSpotlightIndex(null);
      return;
    }

    let rafId: number | null = null;
    const measure = () => {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        const el = document.querySelector<HTMLElement>(stop.selector);
        if (!el) {
          setSpotlightRect(null);
          return;
        }
        setSpotlightRect(el.getBoundingClientRect());
      });
    };

    const initialEl = document.querySelector<HTMLElement>(stop.selector);
    if (initialEl) {
      initialEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
    measure();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSpotlightIndex(null);
      } else if (e.key === "ArrowRight") {
        setSpotlightIndex((idx) =>
          idx === null
            ? null
            : idx + 1 < spotlightStops.length
              ? idx + 1
              : null,
        );
      } else if (e.key === "ArrowLeft") {
        setSpotlightIndex((idx) =>
          idx === null ? null : Math.max(0, idx - 1),
        );
      }
    };

    window.addEventListener("resize", measure, { passive: true });
    window.addEventListener("scroll", measure, { passive: true, capture: true });
    window.addEventListener("keydown", onKey);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [spotlightIndex, spotlightStops]);

  const currentSlide = slides[slideIndex] ?? slides[0];
  const isFirst = slideIndex === 0;
  const isLast = slideIndex === slides.length - 1;
  const activeStop =
    spotlightIndex !== null ? spotlightStops[spotlightIndex] : null;

  return (
    <>
      <ResponsiveSheet
        open={sheetOpen}
        onClose={handleCloseSheet}
        title={currentSlide.title}
        description={currentSlide.eyebrow}
        desktopVariant="modal"
        size="md"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleCloseSheet}
              className="cursor-pointer text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            >
              Skip tour
            </button>

            <div className="flex items-center gap-2">
              {!isFirst ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setSlideIndex((i) => Math.max(0, i - 1))}
                >
                  <ArrowLeft size={14} weight="bold" />
                  <span>Back</span>
                </Button>
              ) : null}

              {isLast ? (
                <>
                  {isDesktop ? (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={handleStartSpotlight}
                    >
                      <Compass size={15} weight="regular" />
                      <span>Point out sidebar</span>
                    </Button>
                  ) : null}
                  <Button type="button" size="sm" onClick={handleCloseSheet}>
                    <Check size={14} weight="bold" />
                    <span>Start working</span>
                  </Button>
                </>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  onClick={() =>
                    setSlideIndex((i) => Math.min(slides.length - 1, i + 1))
                  }
                >
                  <span>Next</span>
                  <ArrowRight size={14} weight="bold" />
                </Button>
              )}
            </div>
          </div>
        }
      >
        <div className="space-y-4">
          {/* Step Progress Dots */}
          <div className="flex items-center gap-1.5">
            {slides.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Go to step ${idx + 1}`}
                onClick={() => setSlideIndex(idx)}
                className={`h-1.5 cursor-pointer rounded-full transition-[width,background-color] duration-150 ${
                  idx === slideIndex
                    ? "w-7 bg-[var(--accent-chambers)]"
                    : idx < slideIndex
                      ? "w-3 bg-[var(--accent-brass)]"
                      : "w-3 bg-[var(--border-strong)]"
                }`}
              />
            ))}
            <span className="ml-auto text-[11px] font-medium tabular-nums text-[var(--ink-muted)]">
              Step {slideIndex + 1} of {slides.length}
            </span>
          </div>

          <TourVisual
            kind={currentSlide.visual}
            roleLabel={formatRole(role)}
            chamberName={chamberName}
          />

          <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
            {currentSlide.summary}
          </p>

          <ul className="space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3.5 text-xs leading-relaxed text-[var(--ink-primary)]">
            {currentSlide.bullets.map((bullet) => (
              <li key={bullet} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-brass)]" />
                <span>{bullet}</span>
              </li>
            ))}
          </ul>
        </div>
      </ResponsiveSheet>

      {/* Optional Desktop Live Pointer Spotlight */}
      {isDesktop && activeStop && spotlightRect ? (
        <div
          className="fixed inset-0 z-50"
          role="dialog"
          aria-modal="true"
          aria-label={activeStop.title}
        >
          {/* Dimmed backdrop */}
          <div
            className="fixed inset-0 bg-[#0B1713]/55 transition-opacity"
            onClick={() => setSpotlightIndex(null)}
          />

          {/* Highlight Ring around Target */}
          <div
            className="pointer-events-none fixed rounded-xl border-2 border-[#E2BC6B] bg-white/6 shadow-[0_0_0_9999px_rgba(11,23,19,0.52)] transition-[opacity] duration-150"
            style={{
              top: Math.max(4, spotlightRect.top - 6),
              left: Math.max(4, spotlightRect.left - 6),
              width: spotlightRect.width + 12,
              height: spotlightRect.height + 12,
            }}
          />

          {/* Anchored Popover Card to the right of the sidebar landmark */}
          <div
            className="fixed w-80 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-4 shadow-2xl"
            style={{
              top: Math.min(
                window.innerHeight - 210,
                Math.max(16, spotlightRect.top - 4),
              ),
              left: Math.min(
                window.innerWidth - 340,
                spotlightRect.right + 18,
              ),
            }}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--accent-brass)]">
                  Landmark {(spotlightIndex ?? 0) + 1} of{" "}
                  {spotlightStops.length}
                </p>
                <h3 className="mt-0.5 font-display text-base font-semibold text-[var(--ink-primary)]">
                  {activeStop.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSpotlightIndex(null)}
                aria-label="Close spotlight tour"
                className="cursor-pointer rounded-md p-1 text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]"
              >
                <X size={15} weight="bold" />
              </button>
            </div>

            <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
              {activeStop.description}
            </p>

            <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3">
              <button
                type="button"
                onClick={() => setSpotlightIndex(null)}
                className="cursor-pointer text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              >
                Done
              </button>
              <div className="flex items-center gap-1.5">
                {(spotlightIndex ?? 0) > 0 ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setSpotlightIndex((idx) =>
                        idx === null ? null : Math.max(0, idx - 1),
                      )
                    }
                  >
                    Back
                  </Button>
                ) : null}
                {(spotlightIndex ?? 0) + 1 < spotlightStops.length ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() =>
                      setSpotlightIndex((idx) =>
                        idx === null ? null : idx + 1,
                      )
                    }
                  >
                    Next
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setSpotlightIndex(null)}
                  >
                    Finish
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
