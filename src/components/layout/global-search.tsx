"use client";

import {
  Buildings,
  CircleNotch,
  Key,
  MagnifyingGlass,
  UsersThree,
} from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import type { GlobalSearchResultItem } from "@/app/api/search/route";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";

export function GlobalSearchTrigger({
  compact = false,
  onOpen,
}: {
  compact?: boolean;
  onOpen: () => void;
}) {
  if (compact) {
    return (
      <button
        type="button"
        onClick={onOpen}
        title="Search portfolio (⌘K)"
        aria-label="Search portfolio"
        className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-[var(--ink-secondary)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)] active:bg-[var(--surface-subtle)] md:h-9 md:w-9"
      >
        <MagnifyingGlass size={20} weight="regular" aria-hidden="true" />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2 text-xs text-[var(--ink-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] active:bg-[var(--surface-subtle)]"
    >
      <span className="flex items-center gap-2">
        <MagnifyingGlass size={14} weight="regular" aria-hidden="true" />
        <span>Search people, properties...</span>
      </span>
      <kbd className="hidden rounded border border-[var(--border-hairline)] bg-[var(--surface-ledger)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--ink-secondary)] lg:inline-block">
        ⌘K
      </kbd>
    </button>
  );
}

export function GlobalSearchDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const listboxId = useId();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GlobalSearchResultItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const cacheRef = useRef<Map<string, GlobalSearchResultItem[]>>(new Map());

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => inputRef.current?.focus());
    } else {
      setQuery("");
      setResults([]);
      setActiveIndex(0);
      cacheRef.current.clear();
    }
  }, [open]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }

    const cacheKey = trimmed.toLowerCase();
    const cached = cacheRef.current.get(cacheKey);
    if (cached) {
      setResults(cached);
      setActiveIndex(0);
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
          if (cacheRef.current.size >= 30) {
            const firstKey = cacheRef.current.keys().next().value;
            if (firstKey !== undefined) cacheRef.current.delete(firstKey);
          }
          cacheRef.current.set(cacheKey, data.results);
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
    }, 280);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  function navigateTo(href: string) {
    onClose();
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
        return <UsersThree size={17} weight="regular" aria-hidden="true" />;
      case "PROPERTY":
        return <Buildings size={17} weight="regular" aria-hidden="true" />;
      case "TENANCY":
        return <Key size={17} weight="regular" aria-hidden="true" />;
    }
  }

  const activeItem = results[activeIndex];
  const activeOptionId = activeItem
    ? `${listboxId}-opt-${activeItem.type}-${activeItem.id}`
    : undefined;

  return (
    <ResponsiveSheet
      open={open}
      onClose={onClose}
      title="Search workspace"
      description="Jump straight to any landlord, property, unit, or tenant."
      desktopVariant="modal"
      size="md"
      footer={
        <div className="hidden items-center justify-between text-xs text-[var(--ink-muted)] md:flex">
          <span>Use ↑ ↓ arrows to navigate, Enter to open</span>
          <span>Esc to close</span>
        </div>
      }
    >
      <div className="space-y-3">
        <div className="relative">
          {loading ? (
            <CircleNotch
              size={16}
              weight="bold"
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 animate-spin text-[var(--accent-chambers)]"
            />
          ) : (
            <MagnifyingGlass
              size={16}
              weight="regular"
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--ink-muted)]"
            />
          )}
          <input
            ref={inputRef}
            type="search"
            role="combobox"
            aria-label="Search tenants, units, properties, or landlords"
            aria-expanded={results.length > 0}
            aria-controls={listboxId}
            aria-activedescendant={activeOptionId}
            aria-autocomplete="list"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder="Search tenants, units, properties, or landlords..."
            className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-canvas)] pr-3 pl-9 text-base text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-chambers)] focus:bg-[var(--surface-ledger)] focus:outline-none md:text-sm"
          />
        </div>

        <p className="sr-only" aria-live="polite" aria-atomic="true">
          {loading
            ? "Searching chamber records..."
            : query.trim().length >= 2
              ? `${results.length} matching ${results.length === 1 ? "record" : "records"} found.`
              : ""}
        </p>

        <div className="max-h-72 overflow-y-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)]">
          {query.trim().length < 2 ? (
            <p className="px-4 py-8 text-center text-xs text-[var(--ink-muted)]">
              Type at least 2 characters to search across your chamber.
            </p>
          ) : loading && results.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-[var(--ink-muted)]">
              Searching chamber records...
            </p>
          ) : results.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-[var(--ink-secondary)]">
              No matching records for &ldquo;{query.trim()}&rdquo;.
            </p>
          ) : (
            <ul
              id={listboxId}
              role="listbox"
              aria-label="Search results"
              className="divide-y divide-[var(--border-hairline)]"
            >
              {results.map((item, idx) => {
                const isSelected = idx === activeIndex;
                return (
                  <li
                    key={`${item.type}-${item.id}`}
                    id={`${listboxId}-opt-${item.type}-${item.id}`}
                    role="option"
                    aria-selected={isSelected}
                  >
                    <button
                      type="button"
                      onClick={() => navigateTo(item.href)}
                      onMouseEnter={() => setActiveIndex(idx)}
                      className={`flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors active:bg-[var(--surface-subtle)] ${
                        isSelected
                          ? "bg-[var(--accent-chambers-soft)]"
                          : "hover:bg-[var(--surface-ledger)]"
                      }`}
                    >
                      <span className="shrink-0 text-[var(--accent-chambers)]">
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
                      <span className="shrink-0 text-xs font-medium text-[var(--ink-muted)]">
                        {item.type === "CLIENT"
                          ? "Landlord"
                          : item.type === "TENANCY"
                            ? "Tenant"
                            : "Property"}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </ResponsiveSheet>
  );
}

export function GlobalSearch({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      <GlobalSearchTrigger compact={compact} onOpen={() => setOpen(true)} />
      <GlobalSearchDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
