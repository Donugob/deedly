"use client";

import {
  Buildings,
  CircleNotch,
  Key,
  MagnifyingGlass,
  UsersThree,
  X,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { GlobalSearchResultItem } from "@/app/api/search/route";
import { FIDUCIARY_EASE } from "@/components/ui/motion";

export function GlobalSearch({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GlobalSearchResultItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => inputRef.current?.focus());
    } else {
      setQuery("");
      setResults([]);
      setActiveIndex(0);
    }
  }, [open]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal },
        );
        if (res.ok) {
          const data = (await res.json()) as {
            results: GlobalSearchResultItem[];
          };
          setResults(data.results);
          setActiveIndex(0);
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setResults([]);
        }
      } finally {
        setLoading(false);
      }
    }, 140);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  function navigateTo(href: string) {
    setOpen(false);
    router.push(href);
  }

  function onInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) =>
        Math.min(prev + 1, Math.max(0, results.length - 1)),
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => Math.max(prev - 1, 0));
    } else if (e.key === "Enter" && results[activeIndex]) {
      e.preventDefault();
      navigateTo(results[activeIndex].href);
    }
  }

  function iconForType(type: GlobalSearchResultItem["type"]) {
    switch (type) {
      case "CLIENT":
        return <UsersThree size={16} weight="regular" />;
      case "PROPERTY":
        return <Buildings size={16} weight="regular" />;
      case "TENANCY":
        return <Key size={16} weight="regular" />;
    }
  }

  return (
    <>
      {compact ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Search portfolio"
          className="rounded-lg p-2 text-[var(--ink-secondary)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]"
        >
          <MagnifyingGlass size={19} weight="regular" />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2 text-xs text-[var(--ink-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
        >
          <span className="flex items-center gap-2">
            <MagnifyingGlass size={14} weight="regular" />
            <span>Quick lookup...</span>
          </span>
          <kbd className="rounded border border-[var(--border-hairline)] bg-[var(--surface-ledger)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--ink-secondary)]">
            ⌘K
          </kbd>
        </button>
      )}

      <AnimatePresence>
        {open ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex items-start justify-center bg-[#0E1B17]/45 px-4 pt-16 backdrop-blur-[2px] sm:pt-24"
            role="dialog"
            aria-modal="true"
            aria-label="Quick portfolio search"
            onClick={() => setOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.98 }}
              transition={{ duration: 0.18, ease: FIDUCIARY_EASE }}
              className="w-full max-w-lg overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--surface-ledger)] shadow-[var(--shadow-popover)]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-2.5 border-b border-[var(--border-hairline)] px-4 py-3.5">
                {loading ? (
                  <CircleNotch
                    size={18}
                    weight="bold"
                    className="animate-spin text-[var(--accent-chambers)]"
                  />
                ) : (
                  <MagnifyingGlass
                    size={18}
                    weight="regular"
                    className="text-[var(--ink-muted)]"
                  />
                )}
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={onInputKeyDown}
                  placeholder="Search tenants, units, properties, or landlords..."
                  className="w-full bg-transparent text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close search"
                  className="rounded-lg p-1 text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]"
                >
                  <X size={16} weight="regular" />
                </button>
              </div>

              <div className="max-h-80 overflow-y-auto">
                {query.trim().length < 2 ? (
                  <p className="px-4 py-7 text-center text-xs text-[var(--ink-muted)]">
                    Type at least 2 characters to jump straight to any tenant,
                    unit, property, or landlord in your chamber.
                  </p>
                ) : loading && results.length === 0 ? (
                  <p className="px-4 py-7 text-center text-xs text-[var(--ink-muted)]">
                    Searching chamber records...
                  </p>
                ) : results.length === 0 ? (
                  <p className="px-4 py-7 text-center text-xs text-[var(--ink-secondary)]">
                    No matching records for &ldquo;{query.trim()}&rdquo;.
                  </p>
                ) : (
                  <ul className="divide-y divide-[var(--border-hairline)]">
                    {results.map((item, idx) => (
                      <li key={`${item.type}-${item.id}`}>
                        <button
                          type="button"
                          onClick={() => navigateTo(item.href)}
                          onMouseEnter={() => setActiveIndex(idx)}
                          className={`flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors ${
                            idx === activeIndex
                              ? "bg-[var(--accent-chambers-soft)]"
                              : "hover:bg-[var(--surface-canvas)]"
                          }`}
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-ledger)] text-[var(--accent-chambers)]">
                            {iconForType(item.type)}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-[var(--ink-primary)]">
                              {item.title}
                            </p>
                            <p className="truncate text-xs text-[var(--ink-secondary)]">
                              {item.subtitle}
                            </p>
                          </div>
                          <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--surface-ledger)] px-2 py-0.5 text-[10px] font-medium text-[var(--ink-muted)]">
                            {item.type.charAt(0) + item.type.slice(1).toLowerCase()}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="hidden items-center justify-between border-t border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-4 py-2 text-[11px] text-[var(--ink-muted)] sm:flex">
                <span>Use ↑ ↓ arrows to navigate, Enter to open</span>
                <span>Esc to close</span>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
