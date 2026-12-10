"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { PendingLinkIndicator } from "@/components/layout/nav-feedback";
import { Badge } from "@/components/ui/badge";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { formatDateRange } from "@/lib/dates";
import { formatTenancyStatus, formatTenancyType } from "@/lib/labels";
import { formatMinorUnits } from "@/lib/money";

export interface SerializedTenancyRow {
  id: string;
  tenancyType: string;
  currency: string;
  agreedRentMinor: string;
  currentCycleStart: string;
  currentCycleEnd: string;
  status: string;
  tenantName: string;
  tenantPhone: string;
  unitLabel: string;
  propertyTitle: string;
  clientName: string;
  urgencyBucket: string | null;
  daysUntilExpiry: number | null;
}

const URGENCY_BADGE: Record<
  string,
  {
    label: string;
    tone: "overdue" | "immediate" | "watch" | "horizon" | "active" | "neutral";
  }
> = {
  OVERDUE: { label: "Overdue", tone: "overdue" },
  DUE_1_30: { label: "1–30 days", tone: "immediate" },
  DUE_31_90: { label: "31–90 days", tone: "watch" },
  NOTICE_HORIZON_3_6M: { label: "3–6m notice", tone: "horizon" },
  ACTIVE_6M_PLUS: { label: "Active", tone: "active" },
};

const LIVE_STATUSES = new Set(["ACTIVE", "NOTICE_SERVED", "IN_LITIGATION"]);

export function TenanciesRegister({
  rows,
}: {
  rows: SerializedTenancyRow[];
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("LIVE");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((t) => {
      const isLive = LIVE_STATUSES.has(t.status);
      if (filter === "LIVE" && !isLive) return false;
      if (filter === "OVERDUE" && t.urgencyBucket !== "OVERDUE") return false;
      if (
        filter === "EXPIRING_90" &&
        t.urgencyBucket !== "DUE_1_30" &&
        t.urgencyBucket !== "DUE_31_90"
      ) {
        return false;
      }
      if (filter === "ENDED" && isLive) return false;
      if (!q) return true;
      return (
        t.tenantName.toLowerCase().includes(q) ||
        t.tenantPhone.toLowerCase().includes(q) ||
        t.unitLabel.toLowerCase().includes(q) ||
        t.propertyTitle.toLowerCase().includes(q) ||
        t.clientName.toLowerCase().includes(q)
      );
    });
  }, [rows, query, filter]);

  const filters = useMemo(
    () => [
      {
        key: "LIVE",
        label: "Active",
        count: rows.filter((r) => LIVE_STATUSES.has(r.status)).length,
      },
      {
        key: "OVERDUE",
        label: "Overdue",
        count: rows.filter((r) => r.urgencyBucket === "OVERDUE").length,
      },
      {
        key: "EXPIRING_90",
        label: "Expiring in 90d",
        count: rows.filter(
          (r) =>
            r.urgencyBucket === "DUE_1_30" || r.urgencyBucket === "DUE_31_90",
        ).length,
      },
      {
        key: "ENDED",
        label: "Ended",
        count: rows.filter((r) => !LIVE_STATUSES.has(r.status)).length,
      },
      { key: "ALL", label: "All records", count: rows.length },
    ],
    [rows],
  );

  return (
    <div className="space-y-4">
      <ListToolbar
        query={query}
        onQueryChange={setQuery}
        placeholder="Search tenant, phone, flat, or property..."
        filters={filters}
        activeFilter={filter}
        onFilterChange={setFilter}
        totalCount={rows.length}
        filteredCount={filtered.length}
        itemNoun={rows.length === 1 ? "tenancy" : "tenancies"}
      />

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] px-5 py-8 text-center text-sm text-[var(--ink-secondary)]">
          No tenants match your search or filter.
        </div>
      ) : (
        <>
          {/* Mobile Grouped Inset List */}
          <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] md:hidden">
            {filtered.map((t) => {
              const badge = t.urgencyBucket
                ? URGENCY_BADGE[t.urgencyBucket]
                : null;
              return (
                <Link
                  key={t.id}
                  href={`/tenancies/${t.id}`}
                  className="block px-4 py-3.5 transition-colors active:bg-[var(--surface-subtle)]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="inline-flex items-center gap-1.5 truncate text-sm font-semibold text-[var(--accent-chambers)]">
                        <span>{t.tenantName}</span>
                        <PendingLinkIndicator />
                      </p>
                      <p className="mt-0.5 truncate text-xs text-[var(--ink-secondary)]">
                        {t.unitLabel}, {t.propertyTitle}
                      </p>
                    </div>
                    {badge ? (
                      <Badge tone={badge.tone} dot>
                        {badge.label}
                      </Badge>
                    ) : (
                      <Badge tone="neutral">
                        {formatTenancyStatus(t.status)}
                      </Badge>
                    )}
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs">
                    <span className="tabular-nums text-[var(--ink-muted)]">
                      {formatDateRange(t.currentCycleStart, t.currentCycleEnd)}
                    </span>
                    <span className="tabular-nums font-semibold text-[var(--ink-primary)]">
                      {formatMinorUnits(t.agreedRentMinor, t.currency)}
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
                  <th className="px-4 py-3">Tenant</th>
                  <th className="px-4 py-3">Premises</th>
                  <th className="px-4 py-3">Current period</th>
                  <th className="px-4 py-3 text-right">Agreed rent</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {filtered.map((t) => {
                  const badge = t.urgencyBucket
                    ? URGENCY_BADGE[t.urgencyBucket]
                    : null;
                  return (
                    <tr
                      key={t.id}
                      className="transition-colors hover:bg-[var(--surface-canvas)]/70"
                    >
                      <td className="px-4 py-3.5">
                        <Link
                          href={`/tenancies/${t.id}`}
                          className="inline-flex items-center gap-1.5 font-medium text-[var(--accent-chambers)] hover:underline"
                        >
                          <span>{t.tenantName}</span>
                          <PendingLinkIndicator />
                        </Link>
                        <p className="text-xs tabular-nums text-[var(--ink-secondary)]">
                          {t.tenantPhone}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        <div className="font-medium text-[var(--ink-primary)]">
                          {t.unitLabel}, {t.propertyTitle}
                        </div>
                        <div className="text-[var(--ink-muted)]">
                          Landlord: {t.clientName}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 tabular-nums text-xs text-[var(--ink-secondary)]">
                        <div>
                          {formatDateRange(
                            t.currentCycleStart,
                            t.currentCycleEnd,
                          )}
                        </div>
                        <div className="text-[var(--ink-muted)]">
                          {formatTenancyType(t.tenancyType)}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums font-medium text-[var(--ink-primary)]">
                        {formatMinorUnits(t.agreedRentMinor, t.currency)}
                      </td>
                      <td className="px-4 py-3.5">
                        {badge ? (
                          <Badge tone={badge.tone} dot>
                            {badge.label}
                          </Badge>
                        ) : (
                          <Badge tone="neutral">
                            {formatTenancyStatus(t.status)}
                          </Badge>
                        )}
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
