"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { PendingLinkIndicator } from "@/components/layout/nav-feedback";
import { Badge } from "@/components/ui/badge";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { formatClientType } from "@/lib/labels";
import { formatBpsAsPercent } from "@/lib/money";

export interface SerializedClientRow {
  id: string;
  fullName: string;
  clientType: string;
  phone: string;
  email: string | null;
  preferredCurrency: string;
  effectiveCommissionBps: number;
  propertyCount: number;
}

export function ClientsRegister({ rows }: { rows: SerializedClientRow[] }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("ALL");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((c) => {
      if (filter !== "ALL" && c.clientType !== filter) return false;
      if (!q) return true;
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.email?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [rows, query, filter]);

  const filters = useMemo(
    () => [
      { key: "ALL", label: "All", count: rows.length },
      {
        key: "INDIVIDUAL",
        label: "Individual",
        count: rows.filter((r) => r.clientType === "INDIVIDUAL").length,
      },
      {
        key: "CORPORATE",
        label: "Corporate",
        count: rows.filter((r) => r.clientType === "CORPORATE").length,
      },
      {
        key: "ESTATE_TRUST",
        label: "Estate / Trust",
        count: rows.filter((r) => r.clientType === "ESTATE_TRUST").length,
      },
    ],
    [rows],
  );

  return (
    <div className="space-y-4">
      <ListToolbar
        query={query}
        onQueryChange={setQuery}
        placeholder="Search landlord name, phone, or email..."
        filters={filters}
        activeFilter={filter}
        onFilterChange={setFilter}
        totalCount={rows.length}
        filteredCount={filtered.length}
        itemNoun={rows.length === 1 ? "landlord" : "landlords"}
      />

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] px-5 py-8 text-center text-sm text-[var(--ink-secondary)]">
          No landlords match your search or filter.
        </div>
      ) : (
        <>
          {/* Mobile Grouped Inset List */}
          <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] md:hidden">
            {filtered.map((client) => (
              <Link
                key={client.id}
                href={`/clients/${client.id}`}
                className="block px-4 py-3.5 transition-colors active:bg-[var(--surface-subtle)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="inline-flex items-center gap-1.5 truncate text-sm font-semibold text-[var(--accent-chambers)]">
                      <span>{client.fullName}</span>
                      <PendingLinkIndicator />
                    </p>
                    <p className="mt-0.5 truncate text-xs tabular-nums text-[var(--ink-secondary)]">
                      {client.phone}
                    </p>
                  </div>
                  <Badge tone="neutral">
                    {formatClientType(client.clientType)}
                  </Badge>
                </div>
                <div className="mt-2 flex items-center justify-between text-xs text-[var(--ink-muted)]">
                  <span className="tabular-nums">
                    {client.propertyCount}{" "}
                    {client.propertyCount === 1 ? "property" : "properties"}
                  </span>
                  <span className="tabular-nums font-medium text-[var(--ink-secondary)]">
                    {client.preferredCurrency.trim()},{" "}
                    {formatBpsAsPercent(client.effectiveCommissionBps)} fee
                  </span>
                </div>
              </Link>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-xs font-medium text-[var(--ink-secondary)]">
                  <th className="px-4 py-3">Landlord</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3 text-right">Properties</th>
                  <th className="px-4 py-3 text-right">Fee rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {filtered.map((client) => (
                  <tr
                    key={client.id}
                    className="transition-colors hover:bg-[var(--surface-canvas)]/70"
                  >
                    <td className="px-4 py-3.5 font-medium text-[var(--ink-primary)]">
                      <Link
                        href={`/clients/${client.id}`}
                        className="inline-flex items-center gap-1.5 text-[var(--accent-chambers)] hover:underline"
                      >
                        <span>{client.fullName}</span>
                        <PendingLinkIndicator />
                      </Link>
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge tone="neutral">
                        {formatClientType(client.clientType)}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[var(--ink-secondary)]">
                      <div className="tabular-nums">{client.phone}</div>
                      {client.email ? (
                        <div className="text-[var(--ink-muted)]">
                          {client.email}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-[var(--ink-primary)]">
                      {client.propertyCount}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-xs text-[var(--ink-secondary)]">
                      {client.preferredCurrency.trim()} ·{" "}
                      {formatBpsAsPercent(client.effectiveCommissionBps)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
