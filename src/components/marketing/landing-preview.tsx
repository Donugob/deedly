"use client";

import {
  Bank,
  CheckCircle,
  Gavel,
  Receipt,
  SealCheck,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { FIDUCIARY_EASE } from "@/components/ui/motion";

const TABS = [
  { id: "ledger" as const, label: "Trust split", icon: Receipt },
  { id: "notices" as const, label: "Notice engine", icon: Gavel },
  { id: "remittance" as const, label: "Remittance", icon: Bank },
];

export function LandingPreview() {
  const [activeTab, setActiveTab] =
    useState<(typeof TABS)[number]["id"]>("ledger");

  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--border-strong)]/80 bg-[var(--surface-ledger)] shadow-[var(--shadow-popover)]">
      {/* Window Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent-chambers)]" />
          <span className="text-xs font-semibold text-[var(--ink-primary)]">
            Okafor &amp; Associates · Ikoyi Portfolio
          </span>
        </div>
        <span className="rounded-full border border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--accent-brass)]">
          Interactive preview
        </span>
      </div>

      {/* Tab Bar with Sliding Active Pill */}
      <div
        role="tablist"
        aria-label="Workspace preview modes"
        className="grid grid-cols-3 gap-1 border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)]/60 p-1.5"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`relative flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                active
                  ? "text-[var(--accent-chambers)]"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              {active ? (
                <motion.span
                  layoutId="landing-preview-tab"
                  transition={{ duration: 0.2, ease: FIDUCIARY_EASE }}
                  className="absolute inset-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-ledger)] shadow-[var(--shadow-card)]"
                />
              ) : null}
              <span className="relative z-10 flex items-center gap-1.5">
                <Icon size={14} weight={active ? "fill" : "regular"} />
                <span>{tab.label}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Animated Preview Content */}
      <div className="min-h-[285px] p-5">
        <AnimatePresence mode="wait" initial={false}>
          {activeTab === "ledger" ? (
            <motion.div
              key="ledger"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: FIDUCIARY_EASE }}
              className="space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-xs font-semibold text-[var(--accent-chambers)]">
                    RCP-2026-0042
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-[var(--ink-primary)]">
                    Flat 3A, Bourdillon Court · Annual Rent
                  </p>
                  <p className="text-xs text-[var(--ink-secondary)]">
                    Tenant: Chinedu Eze · Cycle 2026-01-01 to 2026-12-31
                  </p>
                </div>
                <Badge tone="active" dot>
                  Paid in full
                </Badge>
              </div>

              <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-xs">
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="text-[var(--ink-secondary)]">
                    Gross rent collected
                  </span>
                  <span className="font-semibold tabular-nums text-[var(--ink-primary)]">
                    ₦4,500,000.00
                  </span>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <span className="text-[var(--ink-secondary)]">
                    Chamber management fee (10% · Chamber Revenue)
                  </span>
                  <span className="font-semibold tabular-nums text-[var(--status-overdue-fg)]">
                    -₦450,000.00
                  </span>
                </div>
                <div className="flex items-center justify-between bg-[var(--accent-chambers-soft)]/60 px-3.5 py-3">
                  <span className="font-semibold text-[var(--accent-chambers)]">
                    Net Landlord Trust credit
                  </span>
                  <span className="font-display text-base font-semibold tabular-nums text-[var(--accent-chambers)]">
                    ₦4,050,000.00
                  </span>
                </div>
              </div>

              <p className="flex items-center gap-1.5 text-[11px] text-[var(--ink-muted)]">
                <CheckCircle
                  size={14}
                  weight="fill"
                  className="text-[var(--status-active-fg)]"
                />
                Caution deposits and service charges stay isolated in separate
                buckets.
              </p>
            </motion.div>
          ) : null}

          {activeTab === "notices" ? (
            <motion.div
              key="notices"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: FIDUCIARY_EASE }}
              className="space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[var(--ink-primary)]">
                    Statutory Notice to Quit (Stage 1)
                  </p>
                  <p className="text-xs text-[var(--ink-secondary)]">
                    Yearly tenancy · FCT Abuja (Anniversary-eve rule)
                  </p>
                </div>
                <Badge tone="brass">
                  <SealCheck size={12} weight="fill" />
                  Counsel verified
                </Badge>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3">
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    6-Month service cutoff
                  </p>
                  <p className="mt-1 font-mono text-sm font-semibold text-[var(--ink-primary)]">
                    2026-06-30
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3">
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    Earliest 7-Day Intention
                  </p>
                  <p className="mt-1 font-mono text-sm font-semibold text-[var(--accent-chambers)]">
                    2027-01-01
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)] px-3.5 py-2.5 text-xs text-[var(--ink-primary)]">
                Stage 2 Seven-Day Notice is automatically guarded until Stage 1
                is Counsel-verified, formally served, and expired without
                waiver.
              </div>
            </motion.div>
          ) : null}

          {activeTab === "remittance" ? (
            <motion.div
              key="remittance"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: FIDUCIARY_EASE }}
              className="space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-xs font-semibold text-[var(--accent-chambers)]">
                    STM-2026-0018
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-[var(--ink-primary)]">
                    Chief Adewale Okafor · Multi-Property Settlement
                  </p>
                  <p className="text-xs text-[var(--ink-secondary)]">
                    3 units reconciled · Ready for bank transfer
                  </p>
                </div>
                <Badge tone="immediate" dot>
                  Approved
                </Badge>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3">
                  <p className="text-[11px] text-[var(--ink-muted)]">Gross</p>
                  <p className="mt-1 font-semibold tabular-nums text-[var(--status-active-fg)]">
                    ₦12.00M
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3">
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    Fees &amp; repairs
                  </p>
                  <p className="mt-1 font-semibold tabular-nums text-[var(--status-overdue-fg)]">
                    -₦1.45M
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--accent-chambers)]/25 bg-[var(--accent-chambers-soft)] p-3">
                  <p className="text-[11px] text-[var(--accent-chambers)]">
                    Net payout
                  </p>
                  <p className="mt-1 font-semibold tabular-nums text-[var(--accent-chambers)]">
                    ₦10.55M
                  </p>
                </div>
              </div>

              <p className="text-[11px] text-[var(--ink-muted)]">
                Generates a formal 3-column PDF statement on chamber letterhead
                and reconciles the landlord&apos;s trust ledger to exact zero on
                payout.
              </p>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}
