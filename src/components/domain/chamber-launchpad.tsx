"use client";

import {
  ArrowRight,
  CaretDown,
  Check,
  Sparkle,
  UploadSimple,
  X,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ActionLink, PendingLinkIndicator } from "@/components/layout/nav-feedback";
import { FIDUCIARY_EASE } from "@/components/ui/motion";

export interface LaunchpadStatus {
  chamberId?: string;
  hasChamberProfile?: boolean;
  hasClient: boolean;
  hasPropertyAndUnit: boolean;
  hasTenancy: boolean;
  hasPayment: boolean;
  hasRemittance: boolean;
  firstClientId: string | null;
  firstPropertyId: string | null;
  firstTenancyId: string | null;
}

export interface LaunchpadCapabilities {
  canManageChamber: boolean;
  canWriteClient: boolean;
  canWriteProperty: boolean;
  canWriteTenancy: boolean;
  canLogPayment: boolean;
  canPrepareRemittance: boolean;
  canImport: boolean;
}

export function ChamberLaunchpad({
  status,
  capabilities,
}: {
  status: LaunchpadStatus;
  capabilities?: LaunchpadCapabilities;
}) {
  const caps: LaunchpadCapabilities = capabilities ?? {
    canManageChamber: true,
    canWriteClient: true,
    canWriteProperty: true,
    canWriteTenancy: true,
    canLogPayment: true,
    canPrepareRemittance: true,
    canImport: true,
  };
  const [collapsed, setCollapsed] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const storageKey = status.chamberId
    ? `deedly_launchpad_dismissed_${status.chamberId}`
    : null;

  useEffect(() => {
    if (!storageKey) return;
    try {
      if (window.localStorage.getItem(storageKey) === "1") {
        setDismissed(true);
      }
    } catch {
      // ignore storage access issues
    }
  }, [storageKey]);

  const steps = [
    ...(status.hasChamberProfile !== undefined && caps.canManageChamber
      ? [
          {
            id: "chamber-profile",
            title: "Set up letterhead & rent collection bank",
            description:
              "Add your firm crest, letterhead, and the bank account shown on tenant rent reminders.",
            done: status.hasChamberProfile,
            href: "/settings",
            ctaLabel: "Chamber settings",
          },
        ]
      : []),
    ...(caps.canWriteClient
      ? [
          {
            id: "client",
            title: "Add your first client (landlord)",
            description:
              "Register a retained property owner, family estate, or corporate landlord.",
            done: status.hasClient,
            href: "/clients/new",
            ctaLabel: "Add first client",
          },
        ]
      : []),
    ...(caps.canWriteProperty
      ? [
          {
            id: "property",
            title: "Register a property & rentable units",
            description:
              "Add their building, plaza, duplex, or land parcel along with its rentable units.",
            done: status.hasPropertyAndUnit,
            href: status.firstClientId
              ? `/properties/new?clientId=${status.firstClientId}`
              : "/properties/new",
            ctaLabel: "Add property",
          },
        ]
      : []),
    ...(caps.canWriteTenancy
      ? [
          {
            id: "tenancy",
            title: "Assign your first tenant / lease",
            description:
              "Bind a tenant to a vacant unit, open billing Cycle #1, and configure statutory notice rules.",
            done: status.hasTenancy,
            href: "/tenancies/new",
            ctaLabel: "Assign tenant",
          },
        ]
      : []),
    ...(caps.canLogPayment
      ? [
          {
            id: "payment",
            title: "Log rent & issue a serialized PDF receipt",
            description:
              "Record payment to split your management fee and credit Landlord Trust automatically.",
            done: status.hasPayment,
            href: status.firstTenancyId
              ? `/tenancies/${status.firstTenancyId}`
              : "/tenancies",
            ctaLabel: "Log rent payment",
          },
        ]
      : []),
    ...(caps.canPrepareRemittance
      ? [
          {
            id: "remittance",
            title: "Prepare your first client remittance statement",
            description:
              "Bundle collected rent, fees, and approved expenses into a 3-column PDF payout statement.",
            done: status.hasRemittance,
            href: status.firstClientId
              ? `/remittances/new?clientId=${status.firstClientId}`
              : "/remittances/new",
            ctaLabel: "Prepare remittance",
          },
        ]
      : []),
  ];

  const completedCount = steps.filter((s) => s.done).length;
  if (dismissed || steps.length === 0 || completedCount === steps.length) {
    return null;
  }

  function handleDismiss() {
    setDismissed(true);
    if (storageKey) {
      try {
        window.localStorage.setItem(storageKey, "1");
      } catch {
        // ignore
      }
    }
  }

  const activeStepIndex = steps.findIndex((s) => !s.done);
  const progressPct = Math.round((completedCount / steps.length) * 100);

  return (
    <section className="overflow-hidden rounded-xl border border-[var(--accent-brass-border)] bg-[var(--surface-ledger)] shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--accent-brass-soft)]/55 px-5 py-4">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--accent-brass-border)] bg-[var(--surface-ledger)] text-[var(--accent-brass)]">
            <Sparkle size={16} weight="fill" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
                Chamber launchpad
              </h2>
              <span className="rounded-full border border-[var(--accent-brass-border)] bg-[var(--surface-ledger)] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[var(--accent-brass)]">
                {completedCount} of {steps.length} complete
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
              Follow these steps to set up your chamber and run your first
              end-to-end rent collection and landlord settlement.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {caps.canImport ? (
            <Link
              href="/import"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-chambers)] hover:underline"
            >
              <UploadSimple size={14} weight="regular" />
              <span>Import CSV instead</span>
              <PendingLinkIndicator />
            </Link>
          ) : null}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Expand launchpad" : "Collapse launchpad"}
            className="cursor-pointer rounded-lg p-1.5 text-[var(--ink-secondary)] transition-colors hover:bg-[var(--surface-ledger)] hover:text-[var(--ink-primary)]"
          >
            <CaretDown
              size={15}
              weight="bold"
              className={`transition-transform duration-200 ${collapsed ? "-rotate-90" : ""}`}
            />
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss launchpad"
            title="Dismiss setup guide"
            className="cursor-pointer rounded-lg p-1.5 text-[var(--ink-secondary)] transition-colors hover:bg-[var(--surface-ledger)] hover:text-[var(--ink-primary)]"
          >
            <X size={15} weight="bold" />
          </button>
        </div>
      </div>

      {/* Animated Progress Track */}
      <div className="h-1 bg-[var(--surface-subtle)]">
        <motion.div
          className="h-full bg-[var(--accent-chambers)]"
          initial={{ width: 0 }}
          animate={{ width: `${Math.max(8, progressPct)}%` }}
          transition={{ duration: 0.4, ease: FIDUCIARY_EASE }}
        />
      </div>

      <AnimatePresence initial={false}>
        {!collapsed ? (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: FIDUCIARY_EASE }}
            className="overflow-hidden"
          >
            <ol className="divide-y divide-[var(--border-hairline)]">
              {steps.map((item, idx) => {
                const isNext = idx === activeStepIndex;
                return (
                  <li
                    key={item.id}
                    className={`flex flex-col justify-between gap-3 px-5 py-3.5 sm:flex-row sm:items-center ${
                      isNext ? "bg-[var(--accent-chambers-soft)]/35" : ""
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold tabular-nums transition-colors ${
                          item.done
                            ? "border-[var(--status-active-border)] bg-[var(--status-active-bg)] text-[var(--status-active-fg)]"
                            : isNext
                              ? "border-[var(--accent-chambers)] bg-[var(--accent-chambers)] text-white"
                              : "border-[var(--border-strong)] bg-[var(--surface-canvas)] text-[var(--ink-muted)]"
                        }`}
                      >
                        {item.done ? (
                          <Check size={13} weight="bold" />
                        ) : (
                          idx + 1
                        )}
                      </span>
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-medium ${
                            item.done
                              ? "text-[var(--ink-muted)] line-through"
                              : "text-[var(--ink-primary)]"
                          }`}
                        >
                          {item.title}
                        </p>
                        {!item.done ? (
                          <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                            {item.description}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    {isNext ? (
                      <ActionLink
                        href={item.href}
                        size="sm"
                        className="shrink-0 self-start sm:self-center"
                      >
                        <span>{item.ctaLabel}</span>
                        <ArrowRight size={13} weight="bold" />
                      </ActionLink>
                    ) : !item.done ? (
                      <span className="shrink-0 text-[11px] text-[var(--ink-muted)]">
                        Step {idx + 1}
                      </span>
                    ) : (
                      <span className="shrink-0 text-xs font-medium text-[var(--status-active-fg)]">
                        Done
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </section>
  );
}
