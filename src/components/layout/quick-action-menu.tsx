"use client";

import {
  ArrowLeft,
  ArrowRight,
  Bank,
  Buildings,
  CircleNotch,
  CurrencyNgn,
  Gavel,
  Key,
  MagnifyingGlass,
  Plus,
  Receipt,
  UsersThree,
} from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { QuickPickerTenancy } from "@/app/api/quick-pickers/route";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { hasPermission, type ChamberRole, type Permission } from "@/lib/rbac";

type PickerMode = "menu" | "payment" | "notice";

function TenancyPickerDialog({
  open,
  initialMode,
  role,
  permissions,
  onClose,
}: {
  open: boolean;
  initialMode: PickerMode;
  role?: ChamberRole;
  permissions?: Permission[];
  onClose: () => void;
}) {
  const router = useRouter();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<PickerMode>(initialMode);
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<QuickPickerTenancy[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setMode(initialMode);
    setQuery("");
  }, [initialMode, open]);

  useEffect(() => {
    if (!open || mode === "menu") return;
    requestAnimationFrame(() => searchInputRef.current?.focus());

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/quick-pickers?q=${encodeURIComponent(query.trim())}`,
          { signal: controller.signal },
        );
        if (res.ok) {
          const data = (await res.json()) as {
            tenancies: QuickPickerTenancy[];
          };
          setItems(data.tenancies ?? []);
        }
      } catch {
        // ignore abort
      } finally {
        setLoading(false);
      }
    }, query ? 150 : 0);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, mode, query]);

  function navigateTo(href: string) {
    onClose();
    router.push(href);
  }

  const can = (perm: Permission) => {
    if (permissions) return permissions.includes(perm);
    if (!role) return true;
    return hasPermission(role, perm);
  };

  const canLogPayment = can("payment:log");
  const canRemit = can("remittance:prepare");
  const canExpense = can("expense:log");
  const canDraftNotice = can("notice:draft");
  const canWriteClient = can("client:write");
  const canWriteProperty = can("property:write");
  const canWriteTenancy = can("tenancy:write");
  const createCount =
    Number(canWriteClient) +
    Number(canWriteProperty) +
    Number(canWriteTenancy);
  const createGridClass =
    createCount === 1
      ? "grid-cols-1"
      : createCount === 2
        ? "grid-cols-2"
        : "grid-cols-3";

  const title =
    mode === "payment"
      ? "Log a rent payment"
      : mode === "notice"
        ? "Draft a legal notice"
        : "Quick action";

  const description =
    mode === "payment"
      ? "Choose the tenant who paid to open their receipt form."
      : mode === "notice"
        ? "Choose the tenant to calculate dates and draft a notice."
        : "Start any daily chamber task in one tap.";

  return (
    <ResponsiveSheet
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      desktopVariant="modal"
      size="md"
      headerPrefix={
        mode !== "menu" && initialMode === "menu" ? (
          <button
            type="button"
            onClick={() => setMode("menu")}
            aria-label="Back to quick actions"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]"
          >
            <ArrowLeft size={16} weight="bold" />
          </button>
        ) : null
      }
    >
      {mode === "menu" ? (
        <div className="space-y-3">
          <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)]">
            {canLogPayment ? (
              <button
                type="button"
                onClick={() => setMode("payment")}
                className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[var(--surface-ledger)] active:bg-[var(--surface-subtle)]"
              >
                <div className="flex items-center gap-3">
                  <CurrencyNgn
                    size={20}
                    weight="bold"
                    className="shrink-0 text-[var(--accent-chambers)]"
                  />
                  <div>
                    <p className="text-sm font-semibold text-[var(--ink-primary)]">
                      Log a rent payment
                    </p>
                    <p className="text-xs text-[var(--ink-secondary)]">
                      Record rent, split fees &amp; issue a PDF receipt
                    </p>
                  </div>
                </div>
                <ArrowRight
                  size={15}
                  weight="bold"
                  className="shrink-0 text-[var(--ink-muted)]"
                />
              </button>
            ) : null}

            {canRemit ? (
              <button
                type="button"
                onClick={() => navigateTo("/remittances/new")}
                className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[var(--surface-ledger)] active:bg-[var(--surface-subtle)]"
              >
                <div className="flex items-center gap-3">
                  <Bank
                    size={20}
                    weight="regular"
                    className="shrink-0 text-[var(--accent-brass)]"
                  />
                  <div>
                    <p className="text-sm font-semibold text-[var(--ink-primary)]">
                      Pay out a landlord
                    </p>
                    <p className="text-xs text-[var(--ink-secondary)]">
                      Prepare a remittance statement &amp; payout
                    </p>
                  </div>
                </div>
                <ArrowRight
                  size={15}
                  weight="bold"
                  className="shrink-0 text-[var(--ink-muted)]"
                />
              </button>
            ) : null}

            {canExpense ? (
              <button
                type="button"
                onClick={() => navigateTo("/ledger?action=expense")}
                className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[var(--surface-ledger)] active:bg-[var(--surface-subtle)]"
              >
                <div className="flex items-center gap-3">
                  <Receipt
                    size={20}
                    weight="regular"
                    className="shrink-0 text-[var(--ink-primary)]"
                  />
                  <div>
                    <p className="text-sm font-semibold text-[var(--ink-primary)]">
                      Record a property expense
                    </p>
                    <p className="text-xs text-[var(--ink-secondary)]">
                      Log a repair or maintenance bill from landlord funds
                    </p>
                  </div>
                </div>
                <ArrowRight
                  size={15}
                  weight="bold"
                  className="shrink-0 text-[var(--ink-muted)]"
                />
              </button>
            ) : null}

            {canDraftNotice ? (
              <button
                type="button"
                onClick={() => setMode("notice")}
                className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[var(--surface-ledger)] active:bg-[var(--surface-subtle)]"
              >
                <div className="flex items-center gap-3">
                  <Gavel
                    size={20}
                    weight="regular"
                    className="shrink-0 text-[var(--ink-primary)]"
                  />
                  <div>
                    <p className="text-sm font-semibold text-[var(--ink-primary)]">
                      Draft a legal notice
                    </p>
                    <p className="text-xs text-[var(--ink-secondary)]">
                      Renewal reminder, Notice to Quit, or 7-Day Notice
                    </p>
                  </div>
                </div>
                <ArrowRight
                  size={15}
                  weight="bold"
                  className="shrink-0 text-[var(--ink-muted)]"
                />
              </button>
            ) : null}
          </div>

          {createCount > 0 ? (
            <div className={`grid ${createGridClass} gap-2 pt-1`}>
              {canWriteClient ? (
                <button
                  type="button"
                  onClick={() => navigateTo("/clients/new")}
                  className="flex min-h-[64px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] px-2 py-3 text-center text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-subtle)] active:scale-[0.985]"
                >
                  <UsersThree
                    size={18}
                    weight="regular"
                    className="text-[var(--accent-chambers)]"
                  />
                  <span>Add landlord</span>
                </button>
              ) : null}
              {canWriteProperty ? (
                <button
                  type="button"
                  onClick={() => navigateTo("/properties/new")}
                  className="flex min-h-[64px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] px-2 py-3 text-center text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-subtle)] active:scale-[0.985]"
                >
                  <Buildings
                    size={18}
                    weight="regular"
                    className="text-[var(--accent-chambers)]"
                  />
                  <span>Add property</span>
                </button>
              ) : null}
              {canWriteTenancy ? (
                <button
                  type="button"
                  onClick={() => navigateTo("/tenancies/new")}
                  className="flex min-h-[64px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] px-2 py-3 text-center text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-subtle)] active:scale-[0.985]"
                >
                  <Key
                    size={18}
                    weight="regular"
                    className="text-[var(--accent-chambers)]"
                  />
                  <span>Assign tenant</span>
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="relative">
            <MagnifyingGlass
              size={16}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--ink-muted)]"
            />
            <input
              ref={searchInputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tenant name, flat, or property..."
              className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-canvas)] pr-3 pl-9 text-base text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-chambers)] focus:bg-[var(--surface-ledger)] focus:outline-none md:text-sm"
            />
          </div>

          <div className="max-h-72 overflow-y-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)]">
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-[var(--ink-secondary)]">
                <CircleNotch size={16} className="animate-spin" />
                <span>Loading active tenants...</span>
              </div>
            ) : items.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-xs font-medium text-[var(--ink-primary)]">
                  No active tenants found
                </p>
                <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                  {query
                    ? "Try another name, unit label, or property title."
                    : "Assign a tenant to a vacant unit first."}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[var(--border-hairline)]">
                {items.map((t) => {
                  const targetUrl =
                    mode === "payment"
                      ? `/tenancies/${t.id}?tab=rent&action=log`
                      : `/tenancies/${t.id}?tab=notices&action=draft`;
                  return (
                    <li key={t.id}>
                      <button
                        type="button"
                        onClick={() => navigateTo(targetUrl)}
                        className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--surface-ledger)] active:bg-[var(--surface-subtle)]"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                            {t.tenantName}
                          </p>
                          <p className="truncate text-xs text-[var(--ink-secondary)]">
                            {t.unitLabel}, {t.propertyTitle} — Ends{" "}
                            {t.currentCycleEnd}
                          </p>
                        </div>
                        <span className="shrink-0 text-xs font-semibold tabular-nums text-[var(--accent-chambers)]">
                          {t.agreedRentFormatted}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </ResponsiveSheet>
  );
}

export function QuickActionMenu({
  role,
  permissions,
  compact = false,
  iconOnly = false,
}: {
  role: ChamberRole;
  permissions?: Permission[];
  compact?: boolean;
  iconOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);

  const can = (perm: Permission) => {
    if (permissions) return permissions.includes(perm);
    return hasPermission(role, perm);
  };
  const hasAnyAction =
    can("payment:log") ||
    can("remittance:prepare") ||
    can("expense:log") ||
    can("notice:draft") ||
    can("client:write") ||
    can("property:write") ||
    can("tenancy:write");

  if (!hasAnyAction) {
    return null;
  }

  return (
    <>
      {iconOnly ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          title="Quick action"
          aria-label="Quick action"
          className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg bg-[var(--accent-chambers)] text-white transition-colors hover:bg-[var(--accent-chambers-hover)] active:scale-[0.98]"
        >
          <Plus size={16} weight="bold" />
        </button>
      ) : compact ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Quick action"
          className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg bg-[var(--accent-chambers)] px-3 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-chambers-hover)] active:scale-[0.98]"
        >
          <Plus size={14} weight="bold" />
          <span>New</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[var(--accent-chambers)] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-chambers-hover)] active:scale-[0.985]"
        >
          <Plus size={14} weight="bold" />
          <span>Quick action</span>
        </button>
      )}

      <TenancyPickerDialog
        open={open}
        initialMode="menu"
        role={role}
        permissions={permissions}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

export function TenancyActionPickerButton({
  mode,
  label,
}: {
  mode: "payment" | "notice";
  label: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-9.5 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-chambers)] px-4 text-sm font-medium text-white transition-colors hover:bg-[var(--accent-chambers-hover)] active:scale-[0.985]"
      >
        <Plus size={15} weight="bold" />
        <span>{label}</span>
      </button>

      <TenancyPickerDialog
        open={open}
        initialMode={mode}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
