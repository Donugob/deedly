"use client";

import {
  Bank,
  BookOpenText,
  Buildings,
  CaretDown,
  CaretUpDown,
  Check,
  CircleNotch,
  ClockCounterClockwise,
  Compass,
  FolderLock,
  Gavel,
  GearSix,
  Heart,
  House,
  Key,
  Plus,
  Receipt,
  SidebarSimple,
  SignOut,
  SquaresFour,
  UploadSimple,
  UsersFour,
  UsersThree,
} from "@phosphor-icons/react";
import { motion } from "motion/react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DeedlyLogo } from "@/components/brand/deedly-logo";
import { OPEN_SUPPORT_EVENT } from "@/components/domain/support-deedly-sheet";
import { PendingLinkIndicator } from "@/components/layout/nav-feedback";
import { QuickActionMenu } from "@/components/layout/quick-action-menu";
import { Badge } from "@/components/ui/badge";
import { FIDUCIARY_EASE } from "@/components/ui/motion";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { useToast } from "@/components/ui/toast";
import { signOut } from "@/lib/auth-client";
import { formatRole } from "@/lib/labels";
import {
  canAccessAuditLogs,
  canAccessImport,
  canAccessNotices,
  canAccessRemittances,
  canAccessVault,
  canManageChamber,
  canManageTeam,
  type ChamberRole,
  type Permission,
} from "@/lib/rbac";
import { cn } from "@/lib/utils";
import { switchChamberAction } from "@/modules/chambers/actions";
import { GlobalSearchDialog, GlobalSearchTrigger } from "./global-search";

const WorkspaceTour = dynamic(
  () =>
    import("@/components/domain/workspace-tour").then((m) => m.WorkspaceTour),
  { ssr: false },
);

const SupportDeedlySheet = dynamic(
  () =>
    import("@/components/domain/support-deedly-sheet").then(
      (m) => m.SupportDeedlySheet,
    ),
  { ssr: false },
);

const NAV_GROUPS = [
  {
    label: "Portfolio",
    items: [
      { href: "/dashboard", label: "Overview", icon: House },
      { href: "/clients", label: "Landlords", icon: UsersThree },
      { href: "/properties", label: "Properties", icon: Buildings },
      { href: "/tenancies", label: "Tenants", icon: Key },
    ],
  },
  {
    label: "Money",
    items: [
      { href: "/ledger", label: "Payments", icon: Receipt },
      { href: "/remittances", label: "Payouts", icon: Bank },
    ],
  },
  {
    label: "Legal & files",
    items: [
      { href: "/notices", label: "Notices", icon: Gavel },
      { href: "/vault", label: "Documents", icon: FolderLock },
    ],
  },
  {
    label: "Chamber",
    items: [{ href: "/settings", label: "Settings", icon: GearSix }],
  },
] as const;

const MOBILE_PRIMARY_TABS = [
  { href: "/dashboard", label: "Overview", icon: House },
  { href: "/clients", label: "Landlords", icon: UsersThree },
  { href: "/properties", label: "Properties", icon: Buildings },
  { href: "/tenancies", label: "Tenants", icon: Key },
] as const;

const MOBILE_MORE_TILES = [
  { href: "/ledger", label: "Payments", icon: Receipt },
  { href: "/remittances", label: "Payouts", icon: Bank },
  { href: "/notices", label: "Notices", icon: Gavel },
  { href: "/vault", label: "Documents", icon: FolderLock },
  { href: "/import", label: "Import CSV", icon: UploadSimple },
  { href: "/settings", label: "Settings", icon: GearSix },
  { href: "/settings/team", label: "Team & roles", icon: UsersFour },
  {
    href: "/settings/audit-logs",
    label: "Activity",
    icon: ClockCounterClockwise,
  },
] as const;

function isRouteActive(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === "/dashboard";
  if (href === "/settings") {
    return pathname === "/settings";
  }
  return pathname.startsWith(href);
}

function isSidebarItemActive(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === "/dashboard";
  if (href === "/settings" || href === "/settings/account") {
    return pathname.startsWith("/settings") || pathname.startsWith("/import");
  }
  return pathname.startsWith(href);
}

export interface ChamberMembershipItem {
  chamberId: string;
  chamberName: string;
  role: ChamberRole;
}

export function AppShell({
  activeChamberId,
  chamberName,
  memberships,
  userId,
  userName,
  onboardingTourCompleted,
  role,
  permissions,
  bachsEnabled,
  supportUrl,
  initialSidebarCollapsed = false,
  children,
}: {
  activeChamberId: string;
  chamberName: string;
  memberships: ChamberMembershipItem[];
  userId: string;
  userName: string;
  onboardingTourCompleted: boolean;
  role: ChamberRole;
  permissions: Permission[];
  bachsEnabled: boolean;
  supportUrl: string | null;
  initialSidebarCollapsed?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { toast } = useToast();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    initialSidebarCollapsed,
  );
  const [moreOpen, setMoreOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [switchingToId, setSwitchingToId] = useState<string | null>(null);

  function setSidebarCollapsedPersisted(next: boolean) {
    setSidebarCollapsed(next);
    if (typeof document !== "undefined") {
      const secureAttr = window.location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `deedly_sidebar_collapsed=${next ? "1" : "0"}; path=/; max-age=31536000; SameSite=Lax${secureAttr}`;
    }
  }

  // Close sheets on route change
  useEffect(() => {
    setMoreOpen(false);
    setSwitcherOpen(false);
  }, [pathname]);

  // Keyboard shortcuts: Cmd/Ctrl+B toggles desktop sidebar, Cmd/Ctrl+K toggles single GlobalSearch
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
        return;
      }
      if (key !== "b") return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      setSidebarCollapsed((prev) => {
        const next = !prev;
        const secureAttr = window.location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `deedly_sidebar_collapsed=${next ? "1" : "0"}; path=/; max-age=31536000; SameSite=Lax${secureAttr}`;
        return next;
      });
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Auto-expand sidebar when guided tour is active so desktop spotlights align
  useEffect(() => {
    if (tourOpen && sidebarCollapsed) {
      setSidebarCollapsed(false);
    }
  }, [tourOpen, sidebarCollapsed]);

  // Allow nested pages to trigger workspace tour replay or support modal
  useEffect(() => {
    const onOpenTour = () => setTourOpen(true);
    const onOpenSupport = () => setSupportOpen(true);
    window.addEventListener("deedly:open-tour", onOpenTour);
    window.addEventListener(OPEN_SUPPORT_EVENT, onOpenSupport);
    return () => {
      window.removeEventListener("deedly:open-tour", onOpenTour);
      window.removeEventListener(OPEN_SUPPORT_EVENT, onOpenSupport);
    };
  }, []);

  async function handleSignOut() {
    setMoreOpen(false);
    await signOut();
    router.push("/sign-in");
    router.refresh();
  }

  async function handleSwitchChamber(target: ChamberMembershipItem) {
    if (switchingToId) return;
    if (target.chamberId === activeChamberId) {
      setSwitcherOpen(false);
      return;
    }

    setSwitchingToId(target.chamberId);
    try {
      const res = await switchChamberAction(target.chamberId);
      if (!res.ok) {
        toast({
          title: "Unable to switch chamber",
          description: res.error,
          tone: "info",
        });
        setSwitchingToId(null);
        return;
      }
      setSwitcherOpen(false);
      setSwitchingToId(null);
      toast({
        title: `Switched to ${target.chamberName}`,
        description: `Viewing workspace as ${formatRole(target.role)}.`,
      });
      router.push("/dashboard");
      router.refresh();
    } catch {
      toast({
        title: "Network error",
        description: "Unable to switch chamber right now.",
        tone: "info",
      });
      setSwitchingToId(null);
    }
  }

  const showRemittances = canAccessRemittances(permissions);
  const showNotices = canAccessNotices(permissions);
  const showVault = canAccessVault(permissions);
  const showImport = canAccessImport(permissions);
  const showTeam = canManageTeam(permissions);
  const showAudit = canAccessAuditLogs(permissions);
  const showChamberSettings = canManageChamber(permissions);

  const visibleNavGroups = NAV_GROUPS.map((group) => ({
    label: group.label,
    items: group.items
      .filter((item) => {
        if (item.href === "/remittances") return showRemittances;
        if (item.href === "/notices") return showNotices;
        if (item.href === "/vault") return showVault;
        return true;
      })
      .map((item) =>
        item.href === "/settings" && !showChamberSettings
          ? { ...item, href: "/settings/account" as const }
          : item,
      ),
  })).filter((group) => group.items.length > 0);

  const visibleMobileMoreTiles = MOBILE_MORE_TILES.filter((tile) => {
    if (tile.href === "/remittances") return showRemittances;
    if (tile.href === "/notices") return showNotices;
    if (tile.href === "/vault") return showVault;
    if (tile.href === "/import") return showImport;
    if (tile.href === "/settings") return showChamberSettings;
    if (tile.href === "/settings/team") return showTeam;
    if (tile.href === "/settings/audit-logs") return showAudit;
    return true;
  });

  const formattedRole = formatRole(role);
  const chamberInitials = chamberName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "DC";
  const userInitials = userName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "U";
  const isMoreRouteActive = !MOBILE_PRIMARY_TABS.some((t) =>
    isRouteActive(pathname, t.href),
  );

  return (
    <div
      className={cn(
        "min-h-dvh bg-[var(--surface-canvas)] md:grid",
        sidebarCollapsed
          ? "md:grid-cols-[72px_1fr]"
          : "md:grid-cols-[256px_1fr]",
      )}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[80] focus:rounded-lg focus:bg-[var(--accent-chambers)] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>

      {/* Desktop Navigation Rail */}
      <aside className="hidden overflow-hidden border-r border-[var(--border-hairline)] bg-[var(--surface-ledger)] md:sticky md:top-0 md:flex md:h-dvh md:flex-col md:justify-between">
        <div className="flex min-h-0 flex-1 flex-col">
          <div
            className={cn(
              "border-b border-[var(--border-hairline)] pt-4 pb-3.5",
              sidebarCollapsed ? "px-2.5" : "px-4",
            )}
          >
            {sidebarCollapsed ? (
              <div className="flex flex-col items-center gap-2">
                <Link
                  href="/dashboard"
                  title="Deedly Overview"
                  aria-label="Deedly Overview"
                  className="inline-flex items-center justify-center rounded-lg p-1 transition-colors hover:bg-[var(--surface-canvas)]"
                >
                  <DeedlyLogo variant="mark" />
                </Link>
                <button
                  type="button"
                  onClick={() => setSidebarCollapsedPersisted(false)}
                  title="Expand sidebar (Ctrl+B)"
                  aria-label="Expand sidebar"
                  aria-expanded={false}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-canvas)] hover:text-[var(--ink-primary)]"
                >
                  <SidebarSimple size={16} weight="regular" />
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <Link href="/dashboard" className="inline-block">
                  <DeedlyLogo variant="compact" />
                </Link>
                <button
                  type="button"
                  onClick={() => setSidebarCollapsedPersisted(true)}
                  title="Collapse sidebar (Ctrl+B)"
                  aria-label="Collapse sidebar"
                  aria-expanded={true}
                  className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-canvas)] hover:text-[var(--ink-primary)]"
                >
                  <SidebarSimple size={16} weight="regular" />
                </button>
              </div>
            )}

            {/* Chamber Switcher Trigger */}
            {sidebarCollapsed ? (
              <button
                type="button"
                data-tour="chamber-switcher"
                onClick={() => setSwitcherOpen(true)}
                title={`${chamberName} (${formattedRole}) — Switch chamber`}
                aria-label={`Switch chamber workspace (${chamberName})`}
                className="mx-auto mt-2.5 flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-[11px] font-bold tracking-tight text-[var(--accent-chambers)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]"
              >
                {chamberInitials}
              </button>
            ) : (
              <button
                type="button"
                data-tour="chamber-switcher"
                onClick={() => setSwitcherOpen(true)}
                aria-label="Switch chamber workspace"
                className="mt-2.5 flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2.5 py-2 text-left transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-subtle)]/70"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[var(--ink-primary)]">
                    {chamberName}
                  </p>
                  <p className="truncate text-[11px] text-[var(--ink-muted)]">
                    {formattedRole}
                    {memberships.length > 1
                      ? ` · ${memberships.length} chambers`
                      : ""}
                  </p>
                </div>
                <CaretUpDown
                  size={14}
                  weight="bold"
                  className="shrink-0 text-[var(--ink-muted)]"
                />
              </button>
            )}

            <div
              className={cn(
                "mt-2.5",
                sidebarCollapsed
                  ? "flex flex-col items-center gap-2"
                  : "space-y-2",
              )}
            >
              <div data-tour="quick-action">
                <QuickActionMenu
                  role={role}
                  permissions={permissions}
                  iconOnly={sidebarCollapsed}
                />
              </div>
              <div data-tour="search">
                <GlobalSearchTrigger
                  compact={sidebarCollapsed}
                  onOpen={() => setSearchOpen(true)}
                />
              </div>
            </div>
          </div>

          <nav
            className={cn(
              "flex-1 overflow-y-auto py-4",
              sidebarCollapsed ? "space-y-3 px-2" : "space-y-5 px-3",
            )}
            aria-label="Primary"
          >
            {visibleNavGroups.map((group, groupIdx) => (
              <div
                key={group.label}
                data-tour={group.label === "Money" ? "nav-money" : undefined}
              >
                {sidebarCollapsed ? (
                  groupIdx > 0 ? (
                    <div className="mx-2 mb-2.5 border-t border-[var(--border-hairline)]" />
                  ) : null
                ) : (
                  <p className="mb-1.5 px-2.5 text-xs font-medium text-[var(--ink-muted)]">
                    {group.label}
                  </p>
                )}
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = isSidebarItemActive(pathname, item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        title={sidebarCollapsed ? item.label : undefined}
                        aria-label={sidebarCollapsed ? item.label : undefined}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "relative flex items-center rounded-lg text-[13px] font-medium transition-colors",
                          sidebarCollapsed
                            ? "mx-auto h-10 w-10 justify-center"
                            : "gap-2.5 px-2.5 py-2",
                          active
                            ? "text-[var(--accent-chambers)]"
                            : "text-[var(--ink-secondary)] hover:bg-[var(--surface-canvas)] hover:text-[var(--ink-primary)]",
                        )}
                      >
                        {active ? (
                          <motion.span
                            layoutId="desktop-nav-active"
                            transition={{ duration: 0.2, ease: FIDUCIARY_EASE }}
                            className="absolute inset-0 rounded-lg bg-[var(--accent-chambers-soft)]"
                          />
                        ) : null}
                        <span
                          className={cn(
                            "relative z-10 flex items-center",
                            sidebarCollapsed
                              ? "justify-center"
                              : "w-full gap-2.5",
                          )}
                        >
                          <Icon
                            size={17}
                            weight={active ? "fill" : "regular"}
                            className={
                              active
                                ? "text-[var(--accent-chambers)]"
                                : "text-[var(--ink-muted)]"
                            }
                          />
                          {!sidebarCollapsed ? <span>{item.label}</span> : null}
                          {!sidebarCollapsed ? <PendingLinkIndicator /> : null}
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
        <div
          className={cn(
            "border-t border-[var(--border-hairline)] bg-[var(--surface-canvas)]/40 py-3.5",
            sidebarCollapsed
              ? "flex flex-col items-center gap-2 px-2"
              : "space-y-2.5 px-4",
          )}
        >
          {sidebarCollapsed ? (
            <>
              <button
                type="button"
                onClick={() => setSupportOpen(true)}
                title="Support Deedly"
                aria-label="Support Deedly"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[var(--accent-brass-border)]/80 bg-[var(--accent-brass-soft)]/65 text-[var(--accent-brass)] transition-colors hover:bg-[var(--accent-brass-soft)]"
              >
                <Heart size={16} weight="duotone" />
              </button>
              <Link
                href="/settings/account"
                data-tour="account-link"
                title={`${userName} (${formattedRole}) — Account settings`}
                aria-label="Account settings"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-ledger)] text-[11px] font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--accent-chambers)]"
              >
                {userInitials}
              </Link>
              <Link
                href="/docs"
                title="User guide & docs"
                aria-label="Open Deedly user guide"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--accent-chambers)]"
              >
                <BookOpenText size={16} weight="regular" />
              </Link>
              <button
                type="button"
                onClick={() => setTourOpen(true)}
                title="Workspace tour"
                aria-label="Replay workspace tour"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--accent-chambers)]"
              >
                <Compass size={16} weight="regular" />
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                title="Sign out"
                aria-label="Sign out"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]"
              >
                <SignOut size={16} weight="regular" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setSupportOpen(true)}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg border border-[var(--accent-brass-border)]/80 bg-[var(--accent-brass-soft)]/65 px-3 py-2 text-left transition-colors hover:bg-[var(--accent-brass-soft)]"
              >
                <Heart
                  size={15}
                  weight="duotone"
                  className="shrink-0 text-[var(--accent-brass)]"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold leading-tight text-[var(--ink-primary)]">
                    Support Deedly
                  </p>
                  <p className="mt-0.5 truncate text-[11px] leading-tight text-[var(--ink-secondary)]">
                    Free &amp; open source · Back hosting
                  </p>
                </div>
              </button>

              <div className="flex items-center justify-between gap-1">
                <Link
                  href="/settings/account"
                  data-tour="account-link"
                  className="group min-w-0 flex-1 rounded-lg px-1.5 py-1 transition-colors hover:bg-[var(--surface-subtle)]"
                  title="Manage your profile, password, and 2FA"
                >
                  <p className="truncate text-xs font-semibold text-[var(--ink-primary)] group-hover:text-[var(--accent-chambers)]">
                    {userName}
                  </p>
                  <p className="truncate text-xs text-[var(--ink-muted)]">
                    {formattedRole} · Account
                  </p>
                </Link>
                <Link
                  href="/docs"
                  title="User guide & docs"
                  aria-label="Open Deedly user guide"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--accent-chambers)]"
                >
                  <BookOpenText size={16} weight="regular" />
                </Link>
                <button
                  type="button"
                  onClick={() => setTourOpen(true)}
                  title="Workspace tour"
                  aria-label="Replay workspace tour"
                  className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--accent-chambers)]"
                >
                  <Compass size={16} weight="regular" />
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  title="Sign out"
                  aria-label="Sign out"
                  className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]"
                >
                  <SignOut size={16} weight="regular" />
                </button>
              </div>
            </>
          )}
        </div>
      </aside>

      {/* Main Viewport */}
      <div className="flex min-h-dvh min-w-0 flex-col pb-24 md:pb-0">
        {/* Decluttered Mobile Sticky Header with Tap-to-Switch Chamber */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--surface-ledger)]/96 px-4 backdrop-blur-sm md:hidden">
          <button
            type="button"
            onClick={() => setSwitcherOpen(true)}
            aria-label="Switch chamber workspace"
            className="flex min-w-0 cursor-pointer items-center gap-2.5 text-left active:opacity-75"
          >
            <DeedlyLogo variant="mark" />
            <div className="flex min-w-0 items-center gap-1">
              <p className="truncate font-display text-base leading-tight font-semibold text-[var(--accent-chambers)]">
                {chamberName}
              </p>
              <CaretDown
                size={13}
                weight="bold"
                className="shrink-0 text-[var(--ink-muted)]"
              />
            </div>
          </button>

          <div className="flex shrink-0 items-center gap-1.5">
            <GlobalSearchTrigger compact onOpen={() => setSearchOpen(true)} />
            <QuickActionMenu role={role} permissions={permissions} compact />
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8"
        >
          {children}
        </main>
      </div>

      {/* Native-Grade Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[var(--border-hairline)] bg-[var(--surface-ledger)]/96 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm md:hidden"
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
                "relative flex min-h-[54px] flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium transition-colors active:opacity-75",
                active
                  ? "text-[var(--accent-chambers)]"
                  : "text-[var(--ink-muted)]",
              )}
            >
              {active ? (
                <span className="absolute top-0 h-0.5 w-8 rounded-full bg-[var(--accent-chambers)]" />
              ) : null}
              <Icon size={21} weight={active ? "fill" : "regular"} />
              <span>{item.label}</span>
              <PendingLinkIndicator showInlineSpinner={false} />
            </Link>
          );
        })}

        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-label="More workspace sections"
          aria-expanded={moreOpen}
          className={cn(
            "relative flex min-h-[54px] cursor-pointer flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium transition-colors active:opacity-75",
            isMoreRouteActive || moreOpen
              ? "text-[var(--accent-chambers)]"
              : "text-[var(--ink-muted)]",
          )}
        >
          {isMoreRouteActive ? (
            <span className="absolute top-0 h-0.5 w-8 rounded-full bg-[var(--accent-brass)]" />
          ) : null}
          <SquaresFour
            size={21}
            weight={isMoreRouteActive || moreOpen ? "fill" : "regular"}
          />
          <span>More</span>
        </button>
      </nav>

      {/* Chamber Switcher Modal (Desktop) / iOS Bottom Sheet (Mobile) */}
      <ResponsiveSheet
        open={switcherOpen}
        onClose={() => {
          if (!switchingToId) setSwitcherOpen(false);
        }}
        title="Chamber workspaces"
        description="Switch between chambers you belong to, or set up a new workspace."
        desktopVariant="modal"
        size="sm"
        dismissible={!switchingToId}
        footer={
          <Link
            href="/onboarding"
            onClick={() => setSwitcherOpen(false)}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-4 text-xs font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
          >
            <Plus size={14} weight="bold" />
            <span>Create another chamber</span>
          </Link>
        }
      >
        <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)]">
          {memberships.map((m) => {
            const isCurrent = m.chamberId === activeChamberId;
            const isLoading = switchingToId === m.chamberId;
            return (
              <button
                key={m.chamberId}
                type="button"
                disabled={Boolean(switchingToId)}
                onClick={() => handleSwitchChamber(m)}
                className={cn(
                  "flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors",
                  isCurrent
                    ? "bg-[var(--accent-chambers-soft)]/70"
                    : "hover:bg-[var(--surface-ledger)] active:bg-[var(--surface-subtle)]",
                )}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                    {m.chamberName}
                  </p>
                  <div className="mt-1">
                    <Badge tone={isCurrent ? "active" : "neutral"}>
                      {formatRole(m.role)}
                    </Badge>
                  </div>
                </div>
                {isLoading ? (
                  <CircleNotch
                    size={16}
                    weight="bold"
                    className="shrink-0 animate-spin text-[var(--accent-chambers)]"
                  />
                ) : isCurrent ? (
                  <Check
                    size={17}
                    weight="bold"
                    className="shrink-0 text-[var(--accent-chambers)]"
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      </ResponsiveSheet>

      {/* Mobile iOS-Style Bottom Sheet for Secondary Workspace Sections */}
      <ResponsiveSheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title={chamberName}
        description={`${userName} — ${formattedRole}`}
        desktopVariant="modal"
        size="sm"
        footer={
          <div className="flex items-center justify-between gap-3">
            <Link
              href="/docs"
              onClick={() => setMoreOpen(false)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            >
              <BookOpenText size={15} weight="regular" />
              <span>User guide</span>
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-ledger)] px-3 text-xs font-medium text-[var(--ink-primary)] active:bg-[var(--surface-subtle)]"
            >
              <SignOut size={15} weight="regular" />
              <span>Sign out</span>
            </button>
          </div>
        }
      >
        <div className="space-y-3">
          <Link
            href="/settings/account"
            onClick={() => setMoreOpen(false)}
            className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3.5 py-3 transition-colors hover:bg-[var(--surface-subtle)] active:scale-[0.99]"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                {userName}
              </p>
              <p className="text-xs text-[var(--ink-secondary)]">
                My account, password &amp; two-factor security
              </p>
            </div>
            <span className="shrink-0 text-xs font-medium text-[var(--accent-chambers)]">
              Manage
            </span>
          </Link>

          <button
            type="button"
            onClick={() => {
              setMoreOpen(false);
              setSupportOpen(true);
            }}
            className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--accent-brass-border)]/80 bg-[var(--accent-brass-soft)]/65 px-3.5 py-3 text-left transition-colors hover:bg-[var(--accent-brass-soft)] active:scale-[0.99]"
          >
            <div className="flex items-center gap-2.5">
              <Heart
                size={18}
                weight="duotone"
                className="shrink-0 text-[var(--accent-brass)]"
              />
              <div>
                <p className="text-sm font-semibold text-[var(--ink-primary)]">
                  Support Deedly
                </p>
                <p className="text-xs text-[var(--ink-secondary)]">
                  Free &amp; open source · Help cover hosting &amp; updates
                </p>
              </div>
            </div>
            <span className="shrink-0 text-xs font-semibold text-[var(--accent-brass)]">
              Support
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMoreOpen(false);
              setTourOpen(true);
            }}
            className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3.5 py-3 text-left transition-colors hover:bg-[var(--surface-subtle)] active:scale-[0.99]"
          >
            <div className="flex items-center gap-2.5">
              <Compass
                size={18}
                weight="regular"
                className="shrink-0 text-[var(--accent-chambers)]"
              />
              <div>
                <p className="text-sm font-medium text-[var(--ink-primary)]">
                  Workspace tour
                </p>
                <p className="text-xs text-[var(--ink-secondary)]">
                  Quick 1-minute guide to Deedly
                </p>
              </div>
            </div>
            <span className="shrink-0 text-xs font-medium text-[var(--accent-chambers)]">
              Open
            </span>
          </button>

          <div className="grid grid-cols-2 gap-2.5">
          {visibleMobileMoreTiles.map((tile) => {
            const Icon = tile.icon;
            const active = isRouteActive(pathname, tile.href);
            return (
              <Link
                key={tile.href}
                href={tile.href}
                onClick={() => setMoreOpen(false)}
                className={cn(
                  "flex min-h-[52px] items-center gap-3 rounded-xl border px-3.5 py-3 text-sm font-medium transition-colors active:scale-[0.985]",
                  active
                    ? "border-[var(--accent-chambers)]/30 bg-[var(--accent-chambers-soft)] text-[var(--accent-chambers)]"
                    : "border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)]",
                )}
              >
                <Icon
                  size={19}
                  weight={active ? "fill" : "regular"}
                  className={
                    active
                      ? "shrink-0 text-[var(--accent-chambers)]"
                      : "shrink-0 text-[var(--ink-secondary)]"
                  }
                />
                <span className="truncate">{tile.label}</span>
              </Link>
            );
          })}
          </div>
        </div>
      </ResponsiveSheet>

      <GlobalSearchDialog
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
      />

      {tourOpen || !onboardingTourCompleted ? (
        <WorkspaceTour
          userId={userId}
          userName={userName}
          chamberName={chamberName}
          chamberCount={memberships.length}
          role={role}
          initialCompleted={onboardingTourCompleted}
          externalOpen={tourOpen}
          onExternalOpenChange={setTourOpen}
        />
      ) : null}

      {supportOpen ? (
        <SupportDeedlySheet
          open={supportOpen}
          onClose={() => setSupportOpen(false)}
          bachsEnabled={bachsEnabled}
          fallbackSupportUrl={supportUrl}
          returnTo="dashboard"
        />
      ) : null}
    </div>
  );
}
