"use client";

import {
  Bank,
  Buildings,
  Coffee,
  FolderLock,
  Gavel,
  GearSix,
  House,
  Key,
  List,
  Receipt,
  SignOut,
  SquaresFour,
  UploadSimple,
  UsersThree,
  X,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DeedlyLogo } from "@/components/brand/deedly-logo";
import { PendingLinkIndicator } from "@/components/layout/nav-feedback";
import { FIDUCIARY_EASE } from "@/components/ui/motion";
import { signOut } from "@/lib/auth-client";
import type { ChamberRole } from "@/lib/rbac";
import { cn } from "@/lib/utils";
import { GlobalSearch } from "./global-search";

const NAV_GROUPS = [
  {
    label: "Portfolio",
    items: [
      { href: "/dashboard", label: "Command center", shortLabel: "Home", icon: House },
      { href: "/clients", label: "Clients", shortLabel: "Clients", icon: UsersThree },
      { href: "/properties", label: "Properties", shortLabel: "Assets", icon: Buildings },
      { href: "/tenancies", label: "Tenancies", shortLabel: "Leases", icon: Key },
    ],
  },
  {
    label: "Legal & vault",
    items: [
      { href: "/notices", label: "Statutory notices", shortLabel: "Notices", icon: Gavel },
      { href: "/vault", label: "Document vault", shortLabel: "Vault", icon: FolderLock },
    ],
  },
  {
    label: "Trust accounting",
    items: [
      { href: "/ledger", label: "Trust ledger", shortLabel: "Ledger", icon: Receipt },
      { href: "/remittances", label: "Remittances", shortLabel: "Remit", icon: Bank },
    ],
  },
  {
    label: "Chamber",
    items: [
      { href: "/import", label: "CSV import", shortLabel: "Import", icon: UploadSimple },
      { href: "/settings", label: "Chamber settings", shortLabel: "Settings", icon: GearSix },
    ],
  },
] as const;

const MOBILE_PRIMARY_TABS = [
  { href: "/dashboard", label: "Home", icon: House },
  { href: "/properties", label: "Assets", icon: Buildings },
  { href: "/tenancies", label: "Leases", icon: Key },
  { href: "/ledger", label: "Ledger", icon: Receipt },
] as const;

function isRouteActive(pathname: string, href: string): boolean {
  return href === "/dashboard"
    ? pathname === "/dashboard"
    : pathname.startsWith(href);
}

export function AppShell({
  chamberName,
  userName,
  role,
  supportUrl,
  children,
}: {
  chamberName: string;
  userName: string;
  role: ChamberRole;
  supportUrl: string | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Close mobile drawer on route change or Escape
  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setDrawerOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  async function handleSignOut() {
    await signOut();
    router.push("/sign-in");
    router.refresh();
  }

  const formattedRole = role.charAt(0) + role.slice(1).toLowerCase();
  const isMoreRouteActive = !MOBILE_PRIMARY_TABS.some((t) =>
    isRouteActive(pathname, t.href),
  );

  return (
    <div className="min-h-screen bg-[var(--surface-canvas)] md:grid md:grid-cols-[260px_1fr]">
      {/* Desktop Navigation Rail */}
      <aside className="hidden border-r border-[var(--border-hairline)] bg-[var(--surface-ledger)] md:sticky md:top-0 md:flex md:h-screen md:flex-col md:justify-between">
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="border-b border-[var(--border-hairline)] px-4 pt-4 pb-3.5">
            <Link href="/dashboard" className="inline-block">
              <DeedlyLogo variant="compact" />
            </Link>
            <p className="mt-1.5 truncate text-xs font-medium text-[var(--ink-secondary)]">
              {chamberName}
            </p>
            <div className="mt-3">
              <GlobalSearch />
            </div>
          </div>

          <nav
            className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
            aria-label="Primary"
          >
            {NAV_GROUPS.map((group) => (
              <div key={group.label}>
                <p className="mb-1.5 px-2.5 text-[11px] font-medium text-[var(--ink-muted)]">
                  {group.label}
                </p>
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = isRouteActive(pathname, item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors",
                          active
                            ? "text-[var(--accent-chambers)]"
                            : "text-[var(--ink-secondary)] hover:bg-[var(--surface-canvas)] hover:text-[var(--ink-primary)]",
                        )}
                      >
                        {active ? (
                          <motion.span
                            layoutId="desktop-nav-active"
                            transition={{ duration: 0.2, ease: FIDUCIARY_EASE }}
                            className="absolute inset-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--accent-chambers-soft)]"
                          />
                        ) : null}
                        <span className="relative z-10 flex w-full items-center gap-2.5">
                          <Icon
                            size={17}
                            weight={active ? "fill" : "regular"}
                            className={
                              active
                                ? "text-[var(--accent-chambers)]"
                                : "text-[var(--ink-muted)]"
                            }
                          />
                          <span>{item.label}</span>
                          <PendingLinkIndicator />
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="space-y-3 border-t border-[var(--border-hairline)] bg-[var(--surface-canvas)]/50 px-4 py-3.5">
          {supportUrl ? (
            <a
              href={supportUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 rounded-lg border border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)] px-3 py-2 text-xs font-medium text-[var(--accent-brass)] transition-colors hover:bg-[#f5ead0]"
            >
              <Coffee size={15} weight="regular" />
              <span>Support Deedly (Open Source)</span>
            </a>
          ) : null}

          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[var(--ink-primary)]">
                {userName}
              </p>
              <p className="text-[11px] text-[var(--ink-muted)]">
                {formattedRole}
              </p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign out"
              aria-label="Sign out"
              className="rounded-lg p-1.5 text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]"
            >
              <SignOut size={16} weight="regular" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Viewport */}
      <div className="flex min-h-screen flex-col pb-20 md:pb-0">
        {/* Mobile Sticky Header */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--surface-ledger)]/95 px-4 py-2.5 backdrop-blur-md md:hidden">
          <Link href="/dashboard" className="flex min-w-0 items-center gap-2.5">
            <DeedlyLogo variant="mark" />
            <div className="min-w-0">
              <p className="font-display text-base leading-none font-semibold text-[var(--accent-chambers)]">
                Deedly
              </p>
              <p className="mt-0.5 truncate text-[11px] text-[var(--ink-secondary)]">
                {chamberName}
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-1">
            <GlobalSearch compact />
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open chamber menu"
              aria-expanded={drawerOpen}
              className="rounded-lg p-2 text-[var(--ink-secondary)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]"
            >
              <List size={20} weight="regular" />
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation (4 Core + More Drawer) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[var(--border-hairline)] bg-[var(--surface-ledger)]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        {MOBILE_PRIMARY_TABS.map((item) => {
          const Icon = item.icon;
          const active = isRouteActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex flex-col items-center justify-center gap-0.5 py-2.5 text-[11px] font-medium transition-colors",
                active
                  ? "text-[var(--accent-chambers)]"
                  : "text-[var(--ink-muted)]",
              )}
            >
              {active ? (
                <span className="absolute top-0 h-0.5 w-8 rounded-full bg-[var(--accent-chambers)]" />
              ) : null}
              <Icon size={20} weight={active ? "fill" : "regular"} />
              <span>{item.label}</span>
              <PendingLinkIndicator showInlineSpinner={false} />
            </Link>
          );
        })}

        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="More workspace sections"
          aria-expanded={drawerOpen}
          className={cn(
            "relative flex flex-col items-center justify-center gap-0.5 py-2.5 text-[11px] font-medium transition-colors",
            isMoreRouteActive || drawerOpen
              ? "text-[var(--accent-chambers)]"
              : "text-[var(--ink-muted)]",
          )}
        >
          {isMoreRouteActive ? (
            <span className="absolute top-0 h-0.5 w-8 rounded-full bg-[var(--accent-brass)]" />
          ) : null}
          <SquaresFour
            size={20}
            weight={isMoreRouteActive || drawerOpen ? "fill" : "regular"}
          />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile Full Navigation Drawer */}
      <AnimatePresence>
        {drawerOpen ? (
          <div className="fixed inset-0 z-50 md:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setDrawerOpen(false)}
              className="absolute inset-0 bg-[#0E1B17]/45 backdrop-blur-[2px]"
            />

            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="Chamber navigation menu"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ duration: 0.24, ease: FIDUCIARY_EASE }}
              className="absolute inset-y-0 right-0 flex w-[min(20rem,86vw)] flex-col justify-between border-l border-[var(--border-hairline)] bg-[var(--surface-ledger)] shadow-[var(--shadow-popover)]"
            >
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-4 py-3.5">
                  <DeedlyLogo variant="compact" />
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    aria-label="Close menu"
                    className="rounded-lg p-1.5 text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]"
                  >
                    <X size={18} weight="regular" />
                  </button>
                </div>

                <nav
                  aria-label="All workspace sections"
                  className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
                >
                  {NAV_GROUPS.map((group) => (
                    <div key={group.label}>
                      <p className="mb-1.5 px-2.5 text-[11px] font-medium text-[var(--ink-muted)]">
                        {group.label}
                      </p>
                      <div className="space-y-0.5">
                        {group.items.map((item) => {
                          const Icon = item.icon;
                          const active = isRouteActive(pathname, item.href);
                          return (
                            <Link
                              key={item.href}
                              href={item.href}
                              onClick={() => setDrawerOpen(false)}
                              className={cn(
                                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                                active
                                  ? "border border-[var(--border-hairline)] bg-[var(--accent-chambers-soft)] text-[var(--accent-chambers)]"
                                  : "text-[var(--ink-secondary)] hover:bg-[var(--surface-canvas)] hover:text-[var(--ink-primary)]",
                              )}
                            >
                              <Icon
                                size={18}
                                weight={active ? "fill" : "regular"}
                              />
                              <span>{item.label}</span>
                              <PendingLinkIndicator />
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </nav>
              </div>

              <div className="space-y-3 border-t border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-4 py-4">
                {supportUrl ? (
                  <a
                    href={supportUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 rounded-lg border border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)] px-3 py-2 text-xs font-medium text-[var(--accent-brass)]"
                  >
                    <Coffee size={15} weight="regular" />
                    <span>Support Deedly (Open Source)</span>
                  </a>
                ) : null}

                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[var(--ink-primary)]">
                      {userName}
                    </p>
                    <p className="truncate text-[11px] text-[var(--ink-muted)]">
                      {formattedRole} · {chamberName}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-ledger)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-primary)]"
                  >
                    <SignOut size={14} weight="regular" />
                    <span>Sign out</span>
                  </button>
                </div>
              </div>
            </motion.aside>
          </div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
