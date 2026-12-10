"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { PendingLinkIndicator } from "@/components/layout/nav-feedback";
import { Badge } from "@/components/ui/badge";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { formatPropertyType } from "@/lib/labels";

export interface SerializedPropertyRow {
  id: string;
  title: string;
  propertyType: string;
  addressLine: string;
  city: string;
  state: string;
  lga: string | null;
  titleDocumentType: string | null;
  clientId: string;
  clientName: string;
  unitCount: number;
  occupiedCount: number;
}

export function PropertiesRegister({
  rows,
}: {
  rows: SerializedPropertyRow[];
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("ALL");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((p) => {
      const vacant = Math.max(0, p.unitCount - p.occupiedCount);
      if (filter === "VACANT" && vacant === 0) return false;
      if (
        filter === "FULL" &&
        (p.unitCount === 0 || p.occupiedCount < p.unitCount)
      ) {
        return false;
      }
      if (filter === "NO_UNITS" && p.unitCount > 0) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.addressLine.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q) ||
        p.state.toLowerCase().includes(q) ||
        p.clientName.toLowerCase().includes(q)
      );
    });
  }, [rows, query, filter]);

  const filters = useMemo(
    () => [
      { key: "ALL", label: "All", count: rows.length },
      {
        key: "VACANT",
        label: "Has vacant units",
        count: rows.filter((p) => p.unitCount > p.occupiedCount).length,
      },
      {
        key: "FULL",
        label: "Fully occupied",
        count: rows.filter(
          (p) => p.unitCount > 0 && p.occupiedCount >= p.unitCount,
        ).length,
      },
      {
        key: "NO_UNITS",
        label: "No units yet",
        count: rows.filter((p) => p.unitCount === 0).length,
      },
    ],
    [rows],
  );

  return (
    <div className="space-y-4">
      <ListToolbar
        query={query}
        onQueryChange={setQuery}
        placeholder="Search property name, address, city, or landlord..."
        filters={filters}
        activeFilter={filter}
        onFilterChange={setFilter}
        totalCount={rows.length}
        filteredCount={filtered.length}
        itemNoun={rows.length === 1 ? "property" : "properties"}
      />

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] px-5 py-8 text-center text-sm text-[var(--ink-secondary)]">
          No properties match your search or filter.
        </div>
      ) : (
        <>
          {/* Mobile Grouped Inset List */}
          <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] md:hidden">
            {filtered.map((prop) => {
              const vacant = Math.max(0, prop.unitCount - prop.occupiedCount);
              return (
                <Link
                  key={prop.id}
                  href={`/properties/${prop.id}`}
                  className="block px-4 py-3.5 transition-colors active:bg-[var(--surface-subtle)]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="inline-flex items-center gap-1.5 truncate text-sm font-semibold text-[var(--accent-chambers)]">
                        <span>{prop.title}</span>
                        <PendingLinkIndicator />
                      </p>
                      <p className="mt-0.5 truncate text-xs text-[var(--ink-secondary)]">
                        {prop.city}, {prop.state}
                      </p>
                    </div>
                    <Badge tone="neutral">
                      {formatPropertyType(prop.propertyType)}
                    </Badge>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-[var(--ink-muted)]">
                    <span className="truncate">{prop.clientName}</span>
                    <span className="shrink-0 tabular-nums font-medium text-[var(--ink-secondary)]">
                      {prop.occupiedCount}/{prop.unitCount} occupied
                      {vacant > 0 ? ` (${vacant} vacant)` : ""}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-xs font-medium text-[var(--ink-secondary)]">
                  <th className="px-4 py-3">Property</th>
                  <th className="px-4 py-3">Landlord</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3 text-right">Occupancy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {filtered.map((prop) => {
                  const vacant = Math.max(
                    0,
                    prop.unitCount - prop.occupiedCount,
                  );
                  return (
                    <tr
                      key={prop.id}
                      className="transition-colors hover:bg-[var(--surface-canvas)]/70"
                    >
                      <td className="px-4 py-3.5">
                        <Link
                          href={`/properties/${prop.id}`}
                          className="inline-flex items-center gap-1.5 font-medium text-[var(--accent-chambers)] hover:underline"
                        >
                          <span>{prop.title}</span>
                          <PendingLinkIndicator />
                        </Link>
                        <p className="text-xs text-[var(--ink-secondary)]">
                          {prop.city}, {prop.state}
                          {prop.lga ? ` (${prop.lga})` : ""}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[var(--ink-primary)]">
                        <Link
                          href={`/clients/${prop.clientId}`}
                          className="hover:text-[var(--accent-chambers)] hover:underline"
                        >
                          {prop.clientName}
                        </Link>
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge tone="neutral">
                          {formatPropertyType(prop.propertyType)}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[var(--ink-secondary)]">
                        {prop.titleDocumentType || "—"}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums text-xs">
                        <span className="font-semibold text-[var(--ink-primary)]">
                          {prop.occupiedCount}/{prop.unitCount}
                        </span>
                        {vacant > 0 ? (
                          <span className="ml-1.5 text-[var(--accent-brass)]">
                            ({vacant} vacant)
                          </span>
                        ) : prop.unitCount === 0 ? (
                          <span className="ml-1.5 text-[var(--ink-muted)]">
                            (no units)
                          </span>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
