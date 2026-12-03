"use client";

import {
  Buildings,
  Key,
  MagnifyingGlass,
  UsersThree,
  X,
} from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { GlobalSearchResultItem } from "@/app/api/search/route";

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
    }, 150);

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
      setActiveIndex((prev) => Math.min(prev + 1, Math.max(0, results.length - 1)));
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
          className="rounded p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]"
        >
          <MagnifyingGlass size={18} weight="regular" />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex w-full items-center justify-between gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2.5 py-1.5 text-xs text-[var(--ink-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
        >
          <span className="flex items-center gap-2">
            <MagnifyingGlass size={14} weight="regular" />
            <span>Quick lookup...</span>
          </span>
          <kbd className="rounded border border-[var(--border-hairline)] bg-[var(--surface-ledger)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)]">
            ⌘K
          </kbd>
        </button>
      )}

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 px-4 pt-20"
          role="dialog"
          aria-modal="true"
          aria-label="Quick portfolio search"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-lg border border-[var(--border-strong)] bg-[var(--surface-ledger)] shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 border-b border-[var(--border-hairline)] px-3.5 py-3">
              <MagnifyingGlass
                size={18}
                weight="regular"
                className="text-[var(--ink-muted)]"
              />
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
                className="rounded p-1 text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]"
              >
                <X size={16} weight="regular" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto">
              {query.trim().length < 2 ? (
                <p className="px-4 py-6 text-center text-xs text-[var(--ink-muted)]">
                  Type at least 2 characters to search across your chamber&apos;s
                  tenants, properties, and landlord clients.
                </p>
              ) : loading ? (
                <p className="px-4 py-6 text-center text-xs text-[var(--ink-muted)]">
                  Searching chamber records...
                </p>
              ) : results.length === 0 ? (
                <p className="px-4 py-6 text-center text-xs text-[var(--ink-secondary)]">
                  No matching tenants, properties, or clients found for &ldquo;
                  {query.trim()}&rdquo;.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--border-hairline)]">
                  {results.map((item, idx) => (
                    <li key={`${item.type}-${item.id}`}>
                      <button
                        type="button"
                        onClick={() => navigateTo(item.href)}
                        onMouseEnter={() => setActiveIndex(idx)}
                        className={`flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors ${
                          idx === activeIndex
                            ? "bg-[var(--surface-subtle)]"
                            : "hover:bg-[var(--surface-canvas)]"
                        }`}
                      >
                        <span className="text-[var(--accent-chambers)]">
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
                        <span className="text-[10px] font-medium uppercase tracking-wide text-[var(--ink-muted)]">
                          {item.type}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
