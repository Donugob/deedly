"use client";

import { X } from "@phosphor-icons/react";
import {
  useEffect,
  useId,
  useRef,
  type CSSProperties,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";

const SIZE_MAX_WIDTH: Record<"sm" | "md" | "lg", string> = {
  sm: "28rem",
  md: "34rem",
  lg: "40rem",
};

/**
 * Unified responsive overlay built on native HTML <dialog>.
 * - Mobile (< 768px): iOS-style bottom sheet with grabber pill, 60fps rAF
 *   swipe-down-to-dismiss (zero React re-renders during drag), sticky header,
 *   inner scrollable body, and safe-area footer.
 * - Desktop (>= 768px): centered modal ("modal") or right-anchored slide-over ("drawer").
 */
export function ResponsiveSheet({
  open,
  onClose,
  title,
  description,
  desktopVariant = "modal",
  size = "md",
  dismissible = true,
  headerPrefix,
  footer,
  bodyClassName,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  desktopVariant?: "modal" | "drawer";
  size?: "sm" | "md" | "lg";
  dismissible?: boolean;
  headerPrefix?: ReactNode;
  footer?: ReactNode;
  bodyClassName?: string;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const pressedOutsideRef = useRef(false);
  const dragStartYRef = useRef<number | null>(null);
  const dragStartTimeRef = useRef<number>(0);
  const dragYRef = useRef(0);
  const rafRef = useRef<number | null>(null);

  function resetDragStyles() {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    dragYRef.current = 0;
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.style.transition = "";
      dialog.style.transform = "";
      dialog.style.willChange = "";
    }
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      resetDragStyles();
      dialog.showModal();
    } else if (!open && dialog.open) {
      resetDragStyles();
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  function isOutsideDialog(
    e: React.PointerEvent<HTMLDialogElement>,
    dialog: HTMLDialogElement,
  ) {
    const rect = dialog.getBoundingClientRect();
    return (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    );
  }

  function handleDialogPointerDown(e: React.PointerEvent<HTMLDialogElement>) {
    const dialog = dialogRef.current;
    if (!dialog || !dismissible) {
      pressedOutsideRef.current = false;
      return;
    }
    pressedOutsideRef.current = isOutsideDialog(e, dialog);
  }

  function handleDialogPointerUp(e: React.PointerEvent<HTMLDialogElement>) {
    const dialog = dialogRef.current;
    if (!dialog || !dismissible) return;
    if (pressedOutsideRef.current && isOutsideDialog(e, dialog)) {
      onClose();
    }
    pressedOutsideRef.current = false;
  }

  function handleHeaderPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (!dismissible) return;
    if (typeof window === "undefined" || window.innerWidth >= 768) return;
    if ((e.target as HTMLElement).closest("button, a, input, select, textarea")) {
      return;
    }
    dragStartYRef.current = e.clientY;
    dragStartTimeRef.current = performance.now();
    dragYRef.current = 0;
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.style.transition = "none";
      dialog.style.willChange = "transform";
    }
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handleHeaderPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (dragStartYRef.current === null) return;
    dragYRef.current = Math.max(0, e.clientY - dragStartYRef.current);
    if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        if (dialogRef.current) {
          dialogRef.current.style.transform = `translate3d(0, ${dragYRef.current}px, 0)`;
        }
      });
    }
  }

  function handleHeaderPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (dragStartYRef.current === null) return;
    const delta = e.clientY - dragStartYRef.current;
    const elapsed = Math.max(1, performance.now() - dragStartTimeRef.current);
    const velocity = delta / elapsed; // px per ms
    dragStartYRef.current = null;
    resetDragStyles();

    if (delta > 88 || (delta > 36 && velocity > 0.45)) {
      onClose();
    }
  }

  function handleHeaderPointerCancel() {
    dragStartYRef.current = null;
    resetDragStyles();
  }

  const inlineStyle: CSSProperties = {
    ["--sheet-max-w" as string]: SIZE_MAX_WIDTH[size],
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      data-variant={desktopVariant}
      style={inlineStyle}
      onCancel={(e) => {
        if (!dismissible) {
          e.preventDefault();
          return;
        }
        onClose();
      }}
      onClose={onClose}
      onPointerDown={handleDialogPointerDown}
      onPointerUp={handleDialogPointerUp}
      className="deedly-sheet"
    >
      {/* Sticky Header + Mobile iOS Grabber */}
      <div
        onPointerDown={handleHeaderPointerDown}
        onPointerMove={handleHeaderPointerMove}
        onPointerUp={handleHeaderPointerUp}
        onPointerCancel={handleHeaderPointerCancel}
        className="shrink-0 touch-none select-none border-b border-[var(--border-hairline)] bg-[var(--surface-ledger)] px-5 pt-2.5 pb-3.5 md:touch-auto md:select-auto md:pt-4"
      >
        <div
          aria-hidden="true"
          className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--border-strong)] md:hidden"
        />
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2">
            {headerPrefix ? (
              <div className="mt-0.5 shrink-0">{headerPrefix}</div>
            ) : null}
            <div className="min-w-0">
              <h2
                id={titleId}
                className="font-display text-lg font-semibold leading-snug tracking-[-0.01em] text-[var(--ink-primary)]"
              >
                {title}
              </h2>
              {description ? (
                <p
                  id={descriptionId}
                  className="mt-0.5 text-xs leading-relaxed text-[var(--ink-secondary)]"
                >
                  {description}
                </p>
              ) : null}
            </div>
          </div>
          {dismissible ? (
            <button
              type="button"
              onClick={onClose}
              aria-label={`Close ${title}`}
              className="-mt-1 -mr-1.5 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)] md:h-9 md:w-9"
            >
              <X size={18} weight="regular" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Scrollable Body */}
      <div
        className={cn(
          "min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4",
          !footer && "pb-[max(1.25rem,env(safe-area-inset-bottom))]",
          bodyClassName,
        )}
      >
        {children}
      </div>

      {/* Optional Sticky Footer */}
      {footer ? (
        <div className="shrink-0 border-t border-[var(--border-hairline)] bg-[var(--surface-ledger)] px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
          {footer}
        </div>
      ) : null}
    </dialog>
  );
}
