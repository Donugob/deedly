"use client";

import { CheckCircle, SealCheck } from "@phosphor-icons/react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";

const TABS = [
  { id: "ledger" as const, label: "Rent receipt" },
  { id: "notices" as const, label: "Statutory notice" },
  { id: "remittance" as const, label: "Landlord payout" },
];

export function LandingPreview() {
  const [activeTab, setActiveTab] =
    useState<(typeof TABS)[number]["id"]>("ledger");

  function handleTabKeyDown(
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number,
  ) {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      const next = TABS[(idx + 1) % TABS.length];
      setActiveTab(next.id);
      document.getElementById(`specimen-tab-${next.id}`)?.focus();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      const prev = TABS[(idx - 1 + TABS.length) % TABS.length];
      setActiveTab(prev.id);
      document.getElementById(`specimen-tab-${prev.id}`)?.focus();
    }
  }

  return (
    <div className="overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--surface-ledger)] shadow-[var(--shadow-popover)]">
      {/* Dossier Header */}
      <div className="flex items-baseline justify-between gap-3 border-b border-[var(--border-hairline)] px-5 pt-4 pb-3">
        <div>
          <p className="text-xs font-medium text-[var(--ink-muted)]">
            Okafor &amp; Associates, Ikoyi
          </p>
          <p className="mt-0.5 font-display text-base font-semibold text-[var(--ink-primary)]">
            Chamber ledger specimen
          </p>
        </div>
        <span className="font-mono text-xs text-[var(--ink-muted)]">
          NGN Trust
        </span>
      </div>

      {/* Editorial Underline Tab Bar (Full WAI-ARIA Tabs Pattern, Zero JS Motion Overhead) */}
      <div
        role="tablist"
        aria-label="Workspace specimen views"
        className="flex items-center gap-6 border-b border-[var(--border-hairline)] px-5"
      >
        {TABS.map((tab, idx) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              id={`specimen-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`specimen-panel-${tab.id}`}
              tabIndex={active ? 0 : -1}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className={`relative cursor-pointer py-3 text-xs font-medium transition-colors ${
                active
                  ? "text-[var(--accent-chambers)]"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              <span>{tab.label}</span>
              <span
                aria-hidden="true"
                className={`absolute inset-x-0 bottom-0 h-0.5 bg-[var(--accent-chambers)] transition-opacity duration-150 ${
                  active ? "opacity-100" : "opacity-0"
                }`}
              />
            </button>
          );
        })}
      </div>

      {/* Specimen Body */}
      <div className="min-h-[290px] p-5">
        {activeTab === "ledger" ? (
          <div
            id="specimen-panel-ledger"
            role="tabpanel"
            aria-labelledby="specimen-tab-ledger"
            className="space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs font-medium text-[var(--accent-chambers)]">
                  RCP-2026-0042
                </p>
                <p className="mt-1 text-sm font-semibold text-[var(--ink-primary)]">
                  Flat 3A, Bourdillon Court
                </p>
                <p className="text-xs text-[var(--ink-secondary)]">
                  Chinedu Eze, 1 Jan to 31 Dec 2026
                </p>
              </div>
              <Badge tone="active" dot>
                Paid in full
              </Badge>
            </div>

            <dl className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] text-xs">
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[var(--ink-secondary)]">
                  Gross rent collected
                </dt>
                <dd className="font-semibold tabular-nums text-[var(--ink-primary)]">
                  ₦4,500,000.00
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[var(--ink-secondary)]">
                  Management fee (10%, Chamber account)
                </dt>
                <dd className="font-semibold tabular-nums text-[var(--status-overdue-fg)]">
                  -₦450,000.00
                </dd>
              </div>
              <div className="flex items-center justify-between py-3">
                <dt className="font-semibold text-[var(--accent-chambers)]">
                  Net credited to landlord funds
                </dt>
                <dd className="font-display text-lg font-semibold tabular-nums text-[var(--accent-chambers)]">
                  ₦4,050,000.00
                </dd>
              </div>
            </dl>

            <p className="flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
              <CheckCircle
                size={15}
                weight="fill"
                aria-hidden="true"
                className="shrink-0 text-[var(--status-active-fg)]"
              />
              Caution deposits and service charges remain isolated in separate
              accounts.
            </p>
          </div>
        ) : null}

        {activeTab === "notices" ? (
          <div
            id="specimen-panel-notices"
            role="tabpanel"
            aria-labelledby="specimen-tab-notices"
            className="space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[var(--ink-primary)]">
                  Statutory Notice to Quit (Stage 1)
                </p>
                <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                  Yearly tenancy, FCT Abuja (Anniversary-eve rule)
                </p>
              </div>
              <Badge tone="brass">
                <SealCheck size={12} weight="fill" aria-hidden="true" />
                Counsel verified
              </Badge>
            </div>

            <dl className="grid grid-cols-2 divide-x divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
              <div className="py-3 pr-4">
                <dt className="text-xs text-[var(--ink-muted)]">
                  Latest service cutoff
                </dt>
                <dd className="mt-1 font-display text-lg font-semibold tabular-nums text-[var(--ink-primary)]">
                  30 Jun 2026
                </dd>
              </div>
              <div className="py-3 pl-4">
                <dt className="text-xs text-[var(--ink-muted)]">
                  Earliest 7-Day Intention
                </dt>
                <dd className="mt-1 font-display text-lg font-semibold tabular-nums text-[var(--accent-chambers)]">
                  1 Jan 2027
                </dd>
              </div>
            </dl>

            <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
              Stage 2 Seven-Day Notice stays locked until Stage 1 is signed off
              by Counsel, formally served, and expired without waiver.
            </p>
          </div>
        ) : null}

        {activeTab === "remittance" ? (
          <div
            id="specimen-panel-remittance"
            role="tabpanel"
            aria-labelledby="specimen-tab-remittance"
            className="space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs font-medium text-[var(--accent-chambers)]">
                  STM-2026-0018
                </p>
                <p className="mt-1 text-sm font-semibold text-[var(--ink-primary)]">
                  Chief Adewale Okafor
                </p>
                <p className="text-xs text-[var(--ink-secondary)]">
                  3 units reconciled, ready for bank transfer
                </p>
              </div>
              <Badge tone="immediate" dot>
                Approved
              </Badge>
            </div>

            <dl className="grid grid-cols-3 divide-x divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
              <div className="py-3 pr-3">
                <dt className="text-xs text-[var(--ink-muted)]">Gross</dt>
                <dd className="mt-1 text-sm font-semibold tabular-nums text-[var(--status-active-fg)]">
                  ₦12.00M
                </dd>
              </div>
              <div className="px-3 py-3">
                <dt className="text-xs text-[var(--ink-muted)]">
                  Fees &amp; repairs
                </dt>
                <dd className="mt-1 text-sm font-semibold tabular-nums text-[var(--status-overdue-fg)]">
                  -₦1.45M
                </dd>
              </div>
              <div className="py-3 pl-3">
                <dt className="text-xs text-[var(--accent-chambers)]">
                  Net payout
                </dt>
                <dd className="mt-1 text-sm font-semibold tabular-nums text-[var(--accent-chambers)]">
                  ₦10.55M
                </dd>
              </div>
            </dl>

            <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
              Exports a formal 3-column PDF statement on chamber letterhead and
              clears the landlord&apos;s trust balance to exact zero once
              transferred.
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
