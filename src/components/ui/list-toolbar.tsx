"use client";

import { MagnifyingGlass, X } from "@phosphor-icons/react";

export interface ListFilterOption {
  key: string;
  label: string;
  count?: number;
}

export function ListToolbar({
  query,
  onQueryChange,
  placeholder,
  filters,
  activeFilter,
  onFilterChange,
  totalCount,
  filteredCount,
  itemNoun,
}: {
  query: string;
  onQueryChange: (val: string) => void;
  placeholder: string;
  filters: ListFilterOption[];
  activeFilter: string;
  onFilterChange: (key: string) => void;
  totalCount: number;
  filteredCount: number;
  itemNoun: string;
}) {
  const isFiltered = query.trim().length > 0 || activeFilter !== "ALL";

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <MagnifyingGlass
            size={16}
            weight="regular"
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--ink-muted)]"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder={placeholder}
            aria-label={placeholder}
            className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-ledger)] pr-9 pl-9 text-base text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] transition-colors focus:border-[var(--accent-chambers)] focus:outline-none focus:ring-3 focus:ring-[var(--accent-chambers)]/12 md:text-sm"
          />
          {query ? (
            <button
              type="button"
              onClick={() => onQueryChange("")}
              aria-label="Clear search"
              className="absolute top-1/2 right-2.5 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            >
              <X size={14} weight="bold" />
            </button>
          ) : null}
        </div>

        <p className="text-xs tabular-nums text-[var(--ink-secondary)]">
          {isFiltered ? (
            <>
              Showing{" "}
              <strong className="text-[var(--ink-primary)]">
                {filteredCount}
              </strong>{" "}
              of {totalCount} {itemNoun}
            </>
          ) : (
            <>
              {totalCount} {itemNoun}
            </>
          )}
        </p>
      </div>

      {filters.length > 0 ? (
        <div className="no-scrollbar -mx-4 flex items-center gap-1.5 overflow-x-auto px-4 pb-0.5 sm:mx-0 sm:flex-wrap sm:px-0">
          {filters.map((f) => {
            const active = activeFilter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => onFilterChange(f.key)}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "bg-[var(--accent-chambers)] text-white"
                    : "border border-[var(--border-hairline)] bg-[var(--surface-ledger)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
                }`}
              >
                <span>{f.label}</span>
                {f.count !== undefined ? (
                  <span
                    className={`tabular-nums text-xs ${
                      active ? "text-emerald-100" : "text-[var(--ink-muted)]"
                    }`}
                  >
                    {f.count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
