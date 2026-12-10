"use client";

import {
  CheckCircle,
  Info,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

export type ToastTone = "success" | "error" | "info";

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone: ToastTone;
}

interface ToastContextValue {
  toast: (options: {
    title: string;
    description?: string;
    tone?: ToastTone;
  }) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return { toast: () => {} };
  }
  return ctx;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const popoverRef = useRef<HTMLDivElement>(null);

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    ({
      title,
      description,
      tone = "success",
    }: {
      title: string;
      description?: string;
      tone?: ToastTone;
    }) => {
      const id =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : String(Date.now() + Math.random());

      setItems((prev) => [...prev.slice(-3), { id, title, description, tone }]);
      setTimeout(() => {
        dismiss(id);
      }, 4500);
    },
    [dismiss],
  );

  // Promote toast stack into the browser top-layer via Popover API so toasts
  // stay visible even above open native <dialog> sheets.
  useEffect(() => {
    const el = popoverRef.current;
    if (!el || typeof el.showPopover !== "function") return;
    try {
      if (items.length > 0) {
        if (!el.matches(":popover-open")) {
          el.showPopover();
        }
      } else if (el.matches(":popover-open")) {
        el.hidePopover();
      }
    } catch {
      // Fallback for older Safari/WebKit without Popover API
    }
  }, [items.length]);

  const contextValue = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={contextValue}>
      {children}
      <div
        ref={popoverRef}
        popover="manual"
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed inset-auto right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-auto z-50 m-0 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2 border-0 bg-transparent p-0 md:bottom-5"
      >
        {items.map((item) => {
          const Icon =
            item.tone === "success"
              ? CheckCircle
              : item.tone === "error"
                ? WarningCircle
                : Info;

          const toneClasses =
            item.tone === "success"
              ? "border-[var(--status-active-border)] bg-[var(--surface-ledger)] text-[var(--ink-primary)]"
              : item.tone === "error"
                ? "border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] text-[var(--status-overdue-fg)]"
                : "border-[var(--border-strong)] bg-[var(--surface-ledger)] text-[var(--ink-primary)]";

          const iconColor =
            item.tone === "success"
              ? "text-[var(--status-active-fg)]"
              : item.tone === "error"
                ? "text-[var(--status-overdue-fg)]"
                : "text-[var(--accent-chambers)]";

          return (
            <div
              key={item.id}
              className={`deedly-toast-enter pointer-events-auto flex items-start gap-2.5 rounded-lg border px-3.5 py-3 shadow-[var(--shadow-popover)] ${toneClasses}`}
            >
              <Icon
                size={18}
                weight="fill"
                aria-hidden="true"
                className={`mt-0.5 shrink-0 ${iconColor}`}
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold">{item.title}</p>
                {item.description ? (
                  <p className="mt-0.5 text-xs opacity-85">{item.description}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Dismiss notification"
                className="-mt-1 -mr-1.5 flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md opacity-65 transition-opacity hover:opacity-100"
              >
                <X size={14} weight="regular" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
