"use client";

import { Gavel, Receipt, UserCircle } from "@phosphor-icons/react";
import { useState, type ReactNode } from "react";

export type TenancyTabKey = "rent" | "notices" | "details";

export function TenancyTabs({
  initialTab = "rent",
  noticeCount,
  showNotices = true,
  rentContent,
  noticesContent,
  detailsContent,
}: {
  initialTab?: TenancyTabKey;
  noticeCount: number;
  showNotices?: boolean;
  rentContent: ReactNode;
  noticesContent: ReactNode;
  detailsContent: ReactNode;
}) {
  const [activeTab, setActiveTab] = useState<TenancyTabKey>(
    !showNotices && initialTab === "notices" ? "rent" : initialTab,
  );

  function selectTab(next: TenancyTabKey) {
    setActiveTab(next);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", next);
      url.searchParams.delete("action");
      window.history.replaceState({}, "", url.toString());
    }
  }

  const tabs: Array<{
    key: TenancyTabKey;
    label: string;
    icon: typeof Receipt;
    badge?: number;
  }> = [
    { key: "rent", label: "Rent & receipts", icon: Receipt },
    ...(showNotices
      ? [
          {
            key: "notices" as const,
            label: "Legal notices",
            icon: Gavel,
            badge: noticeCount > 0 ? noticeCount : undefined,
          },
        ]
      : []),
    { key: "details", label: "Lease & tenant info", icon: UserCircle },
  ];

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label="Tenancy sections"
        className="no-scrollbar -mx-4 flex items-center gap-6 overflow-x-auto border-b border-[var(--border-hairline)] px-4 sm:mx-0 sm:px-0"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => selectTab(tab.key)}
              className={`relative inline-flex shrink-0 cursor-pointer items-center gap-2 pb-3 text-sm font-medium transition-colors ${
                active
                  ? "text-[var(--accent-chambers)]"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              <Icon size={16} weight={active ? "fill" : "regular"} />
              <span>{tab.label}</span>
              {tab.badge !== undefined ? (
                <span className="rounded-full bg-[var(--accent-brass-soft)] px-2 py-0.5 text-xs font-semibold tabular-nums text-[var(--accent-brass)]">
                  {tab.badge}
                </span>
              ) : null}
              {active ? (
                <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[var(--accent-chambers)]" />
              ) : null}
            </button>
          );
        })}
      </div>

      {activeTab === "rent" ? (
        <div role="tabpanel" className="space-y-6">
          {rentContent}
        </div>
      ) : activeTab === "notices" ? (
        <div role="tabpanel" className="space-y-6">
          {noticesContent}
        </div>
      ) : (
        <div role="tabpanel" className="space-y-6">
          {detailsContent}
        </div>
      )}
    </div>
  );
}
