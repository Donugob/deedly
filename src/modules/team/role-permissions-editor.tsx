"use client";

import {
  ArrowCounterClockwise,
  CheckCircle,
  LockKey,
  WarningCircle,
} from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { formatRole } from "@/lib/labels";
import {
  CUSTOMIZABLE_ROLES,
  DEFAULT_ROLE_PERMISSIONS,
  isRoleCustomized,
  normalizeRolePermissions,
  PERMISSION_CAPABILITY_GROUPS,
  resolveRolePermissions,
  type ChamberRolePermissions,
  type CustomizableRole,
  type Permission,
} from "@/lib/rbac";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { updateRolePermissionsAction } from "./actions";

export function RolePermissionsEditor({
  initialOverrides,
  canManage,
}: {
  initialOverrides: ChamberRolePermissions | null;
  canManage: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const { isBusy, acquire, release } = useSubmitLock();
  const [activeRole, setActiveRole] = useState<CustomizableRole>("ASSOCIATE");
  const [draft, setDraft] = useState<Record<CustomizableRole, Permission[]>>(
    () => ({
      ASSOCIATE: Array.from(
        resolveRolePermissions("ASSOCIATE", initialOverrides),
      ),
      CLERK: Array.from(resolveRolePermissions("CLERK", initialOverrides)),
      ACCOUNTANT: Array.from(
        resolveRolePermissions("ACCOUNTANT", initialOverrides),
      ),
    }),
  );
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentSet = useMemo(() => new Set(draft[activeRole]), [draft, activeRole]);

  const isDirty = useMemo(() => {
    for (const role of CUSTOMIZABLE_ROLES) {
      const a = normalizeRolePermissions(role, draft[role]);
      const b = Array.from(resolveRolePermissions(role, initialOverrides)).sort();
      if (a.length !== b.length || a.some((p, i) => p !== b[i])) {
        return true;
      }
    }
    return false;
  }, [draft, initialOverrides]);

  function isCapabilityEnabled(perms: readonly Permission[]): boolean {
    return perms.every((p) => currentSet.has(p));
  }

  function toggleCapability(perms: readonly Permission[]) {
    if (!canManage || isBusy) return;
    setSavedNotice(false);
    setError(null);

    setDraft((prev) => {
      const nextSet = new Set(prev[activeRole]);
      const allOn = perms.every((p) => nextSet.has(p));

      if (allOn) {
        for (const p of perms) {
          // Keep shared baseline reads; remove the toggled capability's primary grants
          if (p === "vault:read_financial" && perms.length > 1) continue;
          if (p === "remittance:prepare" && perms.includes("remittance:approve"))
            continue;
          nextSet.delete(p);
        }
        // If disabling prepare_remittances, also disable approve_remittances
        if (perms.includes("remittance:prepare") && !perms.includes("remittance:approve")) {
          nextSet.delete("remittance:approve");
        }
        // If disabling audit_read_financial, also disable audit_read_all
        if (perms.includes("audit:read_financial") && !perms.includes("audit:read_all")) {
          nextSet.delete("audit:read_all");
        }
      } else {
        for (const p of perms) {
          nextSet.add(p);
        }
      }

      return {
        ...prev,
        [activeRole]: normalizeRolePermissions(
          activeRole,
          Array.from(nextSet),
        ),
      };
    });
  }

  function resetActiveRoleToDefault() {
    if (!canManage || isBusy) return;
    setSavedNotice(false);
    setError(null);
    setDraft((prev) => ({
      ...prev,
      [activeRole]: normalizeRolePermissions(
        activeRole,
        DEFAULT_ROLE_PERMISSIONS[activeRole],
      ),
    }));
  }

  async function handleSave() {
    if (!canManage || !acquire()) return;
    setError(null);
    setSavedNotice(false);

    // Only persist roles that differ from defaults (null if all roles match defaults)
    const payload: ChamberRolePermissions = {};
    for (const role of CUSTOMIZABLE_ROLES) {
      if (isRoleCustomized(role, { [role]: draft[role] })) {
        payload[role] = normalizeRolePermissions(role, draft[role]);
      }
    }

    try {
      const res = await updateRolePermissionsAction(
        Object.keys(payload).length > 0 ? payload : null,
      );
      if (!res.ok) {
        setError(res.error);
        release();
        return;
      }
      setSavedNotice(true);
      toast({
        title: "Role permissions updated",
        description:
          "Staff access levels take effect immediately across your chamber.",
      });
      release();
      router.refresh();
    } catch {
      setError("Network error while saving permissions. Please try again.");
      release();
    }
  }

  const activeIsCustom = isRoleCustomized(activeRole, {
    [activeRole]: draft[activeRole],
  });

  return (
    <section className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
      <div className="border-b border-[var(--border-hairline)] px-5 py-4">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
              Role permissions policy
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
              Choose exactly what Associates, Clerks, and Accountants can do in
              this chamber.
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-1.5 text-xs text-[var(--ink-secondary)]">
            <LockKey size={13} weight="fill" className="text-[var(--accent-chambers)]" />
            <span>Principal always keeps full access &amp; payment reversals</span>
          </div>
        </div>

        {/* Role Selector Tabs */}
        <div
          role="tablist"
          aria-label="Customizable chamber roles"
          className="no-scrollbar -mx-5 mt-4 flex items-center gap-5 overflow-x-auto border-t border-[var(--border-hairline)] px-5 pt-3 sm:mx-0 sm:px-0"
        >
          {CUSTOMIZABLE_ROLES.map((role) => {
            const active = activeRole === role;
            const customized = isRoleCustomized(role, { [role]: draft[role] });
            return (
              <button
                key={role}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveRole(role)}
                className={`relative inline-flex shrink-0 cursor-pointer items-center gap-2 pb-2.5 text-sm font-medium transition-colors ${
                  active
                    ? "text-[var(--accent-chambers)]"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                <span>{formatRole(role)}</span>
                {customized ? <Badge tone="brass">Customised</Badge> : null}
                {active ? (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[var(--accent-chambers)]" />
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* Capability Groups */}
      <div className="divide-y divide-[var(--border-hairline)]">
        {PERMISSION_CAPABILITY_GROUPS.map((group) => (
          <div key={group.id} className="px-5 py-4">
            <h3 className="text-xs font-semibold text-[var(--ink-muted)]">
              {group.title}
            </h3>
            <div className="mt-3 divide-y divide-[var(--border-hairline)]">
              {group.items.map((item) => {
                const enabled = isCapabilityEnabled(item.permissions);
                return (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--ink-primary)]">
                        {item.label}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                        {item.description}
                      </p>
                      {item.note ? (
                        <p className="mt-1 text-xs font-medium text-[var(--accent-brass)]">
                          {item.note}
                        </p>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      aria-label={`${item.label} for ${formatRole(activeRole)}`}
                      disabled={!canManage || isBusy}
                      onClick={() => toggleCapability(item.permissions)}
                      className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-chambers)] disabled:cursor-not-allowed disabled:opacity-60 ${
                        enabled
                          ? "bg-[var(--accent-chambers)]"
                          : "bg-[var(--border-strong)]"
                      }`}
                    >
                      <span
                        className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
                          enabled ? "translate-x-5.5" : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {error ? (
        <div className="mx-5 mb-4 flex items-start gap-2 rounded-lg border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--status-overdue-fg)]">
          <WarningCircle size={15} weight="fill" className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {canManage ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] bg-[var(--surface-canvas)]/60 px-5 py-3.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={!activeIsCustom || isBusy}
            onClick={resetActiveRoleToDefault}
          >
            <ArrowCounterClockwise size={14} weight="regular" />
            <span>Reset {formatRole(activeRole)} to default</span>
          </Button>

          <div className="flex items-center gap-3">
            {savedNotice && !isDirty ? (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--status-active-fg)]">
                <CheckCircle size={15} weight="fill" />
                Saved
              </span>
            ) : null}
            <Button
              type="button"
              variant="primary"
              size="sm"
              loading={isBusy}
              disabled={!isDirty}
              onClick={handleSave}
            >
              {isBusy ? "Saving..." : "Save permissions"}
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
