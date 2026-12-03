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
  Receipt,
  SignOut,
  UploadSimple,
  UsersThree,
} from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "@/lib/auth-client";
import type { ChamberRole } from "@/lib/rbac";
import { cn } from "@/lib/utils";
import { GlobalSearch } from "./global-search";

const NAV_ITEMS = [
  { href: "/", label: "Command center", shortLabel: "Home", icon: House },
  { href: "/clients", label: "Clients", shortLabel: "Clients", icon: UsersThree },
  { href: "/properties", label: "Properties", shortLabel: "Assets", icon: Buildings },
  { href: "/tenancies", label: "Tenancies", shortLabel: "Tenancies", icon: Key },
  { href: "/notices", label: "Statutory notices", shortLabel: "Notices", icon: Gavel },
  { href: "/ledger", label: "Trust ledger", shortLabel: "Ledger", icon: Receipt },
  { href: "/remittances", label: "Remittances", shortLabel: "Remit", icon: Bank },
  { href: "/vault", label: "Document vault", shortLabel: "Vault", icon: FolderLock },
  { href: "/import", label: "CSV import", shortLabel: "Import", icon: UploadSimple },
  { href: "/settings", label: "Chamber settings", shortLabel: "Settings", icon: GearSix },
];

const MOBILE_NAV_ITEMS = [
  NAV_ITEMS[0],
  NAV_ITEMS[2],
  NAV_ITEMS[3],
  NAV_ITEMS[4],
  NAV_ITEMS[5],
];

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

  async function handleSignOut() {
    await signOut();
    router.push("/sign-in");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-[var(--surface-canvas)] md:grid md:grid-cols-[248px_1fr]">
      {/* Desktop Navigation Rail */}
      <aside className="hidden border-r border-[var(--border-hairline)] bg-[var(--surface-ledger)] md:flex md:flex-col md:justify-between">
        <div>
          <div className="border-b border-[var(--border-hairline)] px-5 py-4">
            <Link href="/" className="block">
              <span className="text-base font-semibold tracking-tight text-[var(--accent-chambers)]">
                Deedly
              </span>
            </Link>
            <p className="mt-0.5 truncate text-xs text-[var(--ink-secondary)]">
              {chamberName}
            </p>
            <div className="mt-3">
              <GlobalSearch />
            </div>
          </div>

          <nav className="space-y-0.5 px-3 py-4" aria-label="Primary">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                    active
                      ? "bg-[var(--surface-subtle)] text-[var(--accent-chambers)]"
                      : "text-[var(--ink-secondary)] hover:bg-[var(--surface-canvas)] hover:text-[var(--ink-primary)]",
                  )}
                >
                  <Icon size={18} weight={active ? "fill" : "regular"} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 border-t border-[var(--border-hairline)] px-4 py-4">
          {supportUrl ? (
            <a
              href={supportUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2 text-xs text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
            >
              <Coffee size={15} weight="regular" />
              <span>Support Deedly (Open Source)</span>
            </a>
          ) : null}

          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-[var(--ink-primary)]">
                {userName}
              </p>
              <p className="text-[11px] text-[var(--ink-muted)]">
                {role.charAt(0) + role.slice(1).toLowerCase()}
              </p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign out"
              className="rounded p-1.5 text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]"
            >
              <SignOut size={16} weight="regular" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-h-screen flex-col pb-16 md:pb-0">
        <header className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--surface-ledger)] px-4 py-3 md:hidden">
          <div className="min-w-0">
            <Link
              href="/"
              className="text-sm font-semibold text-[var(--accent-chambers)]"
            >
              Deedly
            </Link>
            <p className="truncate text-xs text-[var(--ink-secondary)]">
              {chamberName}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <GlobalSearch compact />
            <button
              type="button"
              onClick={handleSignOut}
              className="rounded p-1.5 text-[var(--ink-secondary)]"
              aria-label="Sign out"
            >
              <SignOut size={18} weight="regular" />
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-[var(--border-hairline)] bg-[var(--surface-ledger)] md:hidden"
      >
        {MOBILE_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium",
                active
                  ? "text-[var(--accent-chambers)]"
                  : "text-[var(--ink-muted)]",
              )}
            >
              <Icon size={20} weight={active ? "fill" : "regular"} />
              <span>{item.shortLabel}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
