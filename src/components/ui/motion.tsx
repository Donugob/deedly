"use client";

import { CaretDown, WarningCircle } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const FIDUCIARY_EASE: [number, number, number, number] = [
  0.22, 1, 0.36, 1,
];

/**
 * Clean, immediate route content container (no sluggish fade-slide on dashboard switches).
 */
export function PageReveal({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={className}>{children}</div>;
}

/**
 * Directional slide transition for multi-step wizards (Onboarding, Assign Tenancy).
 */
export function WizardStepTransition({
  stepKey,
  direction = 1,
  children,
}: {
  stepKey: string | number;
  direction?: 1 | -1;
  children: ReactNode;
}) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={stepKey}
        initial={{ opacity: 0, x: direction * 18 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: direction * -18 }}
        transition={{ duration: 0.2, ease: FIDUCIARY_EASE }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

/**
 * Smooth collapsible form or detail section so secondary fields never overwhelm the user.
 */
export function CollapsibleSection({
  title,
  description,
  badge,
  defaultOpen = false,
  keepMounted = false,
  className,
  children,
}: {
  title: string;
  description?: string;
  badge?: string;
  defaultOpen?: boolean;
  keepMounted?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const contentId = useId();

  return (
    <div
      className={cn(
        "rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)]/60 transition-colors",
        open && "border-[var(--border-strong)]/70 bg-[var(--surface-ledger)]",
        className,
      )}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--surface-subtle)]/50"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-[var(--ink-primary)]">
              {title}
            </span>
            {badge ? (
              <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--surface-ledger)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-muted)]">
                {badge}
              </span>
            ) : null}
          </div>
          {description ? (
            <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
              {description}
            </p>
          ) : null}
        </div>
        <CaretDown
          size={16}
          weight="regular"
          className={cn(
            "shrink-0 text-[var(--ink-muted)] transition-transform duration-200",
            open && "rotate-180 text-[var(--accent-chambers)]",
          )}
        />
      </button>

      {keepMounted || open ? (
        <div
          id={contentId}
          aria-hidden={!open}
          inert={!open}
          className={cn(
            "grid transition-[grid-template-rows,opacity] duration-200 ease-out",
            open
              ? "grid-rows-[1fr] opacity-100"
              : "grid-rows-[0fr] opacity-0",
          )}
        >
          <div className="overflow-hidden">
            <div className="border-t border-[var(--border-hairline)] px-4 py-4">
              {children}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Accessible native <dialog> modal for destructive or irreversible fiduciary confirmations.
 * Uses showModal() for built-in top-layer, inert background, Esc handling, and focus restoration.
 */
export function ConfirmDialog({
  open,
  onClose,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "danger",
  loading = false,
  confirmDisabled = false,
  onConfirm,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "primary";
  loading?: boolean;
  confirmDisabled?: boolean;
  onConfirm: () => void;
  children?: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = useRef(false);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  function isOutside(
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

  function handlePointerDown(e: React.PointerEvent<HTMLDialogElement>) {
    const dialog = dialogRef.current;
    if (!dialog || loading) {
      pressedOutsideRef.current = false;
      return;
    }
    pressedOutsideRef.current = isOutside(e, dialog);
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDialogElement>) {
    const dialog = dialogRef.current;
    if (!dialog || loading) return;
    if (pressedOutsideRef.current && isOutside(e, dialog)) {
      onClose();
    }
    pressedOutsideRef.current = false;
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(e) => {
        if (loading) {
          e.preventDefault();
          return;
        }
        onClose();
      }}
      onClose={onClose}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      className="deedly-dialog"
    >
      <div className="px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:p-5">
        <div
          aria-hidden="true"
          className="mx-auto mb-3.5 h-1 w-10 rounded-full bg-[var(--border-strong)] md:hidden"
        />
        <div className="flex items-start gap-3">
          {variant === "danger" ? (
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] text-[var(--status-overdue-fg)]">
              <WarningCircle size={18} weight="fill" />
            </span>
          ) : null}
          <div className="min-w-0 flex-1">
            <h2
              id={titleId}
              className="font-display text-lg font-semibold leading-snug text-[var(--ink-primary)]"
            >
              {title}
            </h2>
            <p
              id={descriptionId}
              className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]"
            >
              {description}
            </p>
          </div>
        </div>

        {children ? <div className="mt-4">{children}</div> : null}

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={loading}
            onClick={onClose}
            autoFocus={variant === "danger"}
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={variant}
            size="sm"
            loading={loading}
            disabled={confirmDisabled}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
