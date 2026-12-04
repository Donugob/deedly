"use client";

import {
  CheckCircle,
  Info,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import {
  createContext,
  useCallback,
  useContext,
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

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed right-4 bottom-20 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2 md:bottom-5"
      >
        <AnimatePresence initial={false}>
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
              <motion.div
                key={item.id}
                layout
                initial={{ opacity: 0, y: 12, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.97 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className={`pointer-events-auto flex items-start gap-2.5 rounded-lg border px-3.5 py-3 shadow-[var(--shadow-popover)] ${toneClasses}`}
              >
                <Icon
                  size={18}
                  weight="fill"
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
                  className="rounded p-0.5 opacity-60 transition-opacity hover:opacity-100"
                >
                  <X size={14} weight="regular" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
