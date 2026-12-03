"use client";

import { UserPlus } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input, Select } from "@/components/ui/input";
import { CHAMBER_ROLES, type ChamberRole } from "@/lib/rbac";
import {
  addMemberAction,
  toggleMemberActiveAction,
  updateMemberRoleAction,
} from "./actions";

export interface TeamMemberRow {
  membershipId: string;
  userId: string;
  fullName: string;
  email: string;
  role: ChamberRole;
  isActive: boolean;
  joinedDate: string;
}

export function TeamManager({
  members,
  canManage,
  currentUserId,
}: {
  members: TeamMemberRow[];
  canManage: boolean;
  currentUserId: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function handleAdd(formData: FormData) {
    setError(null);
    setSuccess(null);
    startTransition(async () => {
      const res = await addMemberAction(formData);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSuccess("Team member added and notified.");
      router.refresh();
    });
  }

  function handleRoleChange(membershipId: string, newRole: ChamberRole) {
    setError(null);
    setSuccess(null);
    startTransition(async () => {
      const res = await updateMemberRoleAction(membershipId, newRole);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSuccess("Member role updated.");
      router.refresh();
    });
  }

  function handleToggleActive(membershipId: string, isActive: boolean) {
    setError(null);
    setSuccess(null);
    startTransition(async () => {
      const res = await toggleMemberActiveAction(membershipId, isActive);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSuccess(isActive ? "Member reactivated." : "Member deactivated.");
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {error ? (
        <div className="rounded-md border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-4 py-2.5 text-xs font-medium text-[var(--status-overdue-fg)]">
          {error}
        </div>
      ) : null}
      {success ? (
        <div className="rounded-md border border-[var(--status-active-border)] bg-[var(--status-active-bg)] px-4 py-2.5 text-xs font-medium text-[var(--status-active-fg)]">
          {success}
        </div>
      ) : null}

      {canManage ? (
        <section className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-5">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--ink-primary)]">
            <UserPlus size={16} weight="regular" />
            Add chamber member
          </h2>
          <form action={handleAdd} className="grid gap-4 sm:grid-cols-4">
            <div>
              <FieldLabel htmlFor="tm-name" required>
                Full name
              </FieldLabel>
              <Input
                id="tm-name"
                name="fullName"
                placeholder="Barr. Tunde Bakare"
                required
              />
            </div>
            <div>
              <FieldLabel htmlFor="tm-email" required>
                Work email
              </FieldLabel>
              <Input
                id="tm-email"
                name="email"
                type="email"
                placeholder="tunde@chambers.ng"
                required
              />
            </div>
            <div>
              <FieldLabel htmlFor="tm-role" required>
                RBAC role
              </FieldLabel>
              <Select id="tm-role" name="role" defaultValue="ASSOCIATE">
                {CHAMBER_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r.charAt(0) + r.slice(1).toLowerCase()}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex items-end">
              <Button type="submit" disabled={isPending} className="w-full">
                {isPending ? "Adding..." : "Add member"}
              </Button>
            </div>
          </form>
        </section>
      ) : null}

      <section className="overflow-x-auto rounded-md border border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-xs font-medium text-[var(--ink-secondary)]">
              <th className="px-4 py-2.5">Member</th>
              <th className="px-4 py-2.5">Role</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5">Added</th>
              {canManage ? <th className="px-4 py-2.5 text-right">Actions</th> : null}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-hairline)]">
            {members.map((m) => (
              <tr key={m.membershipId}>
                <td className="px-4 py-3">
                  <p className="font-medium text-[var(--ink-primary)]">
                    {m.fullName}
                    {m.userId === currentUserId ? (
                      <span className="ml-1.5 text-xs text-[var(--ink-muted)]">
                        (You)
                      </span>
                    ) : null}
                  </p>
                  <p className="text-xs text-[var(--ink-secondary)]">{m.email}</p>
                </td>
                <td className="px-4 py-3">
                  {canManage ? (
                    <Select
                      aria-label={`Role for ${m.fullName}`}
                      value={m.role}
                      disabled={isPending}
                      onChange={(e) =>
                        handleRoleChange(
                          m.membershipId,
                          e.target.value as ChamberRole,
                        )
                      }
                      className="h-8 w-36 text-xs"
                    >
                      {CHAMBER_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r.charAt(0) + r.slice(1).toLowerCase()}
                        </option>
                      ))}
                    </Select>
                  ) : (
                    <Badge tone="neutral">{m.role}</Badge>
                  )}
                </td>
                <td className="px-4 py-3">
                  <Badge tone={m.isActive ? "active" : "overdue"}>
                    {m.isActive ? "Active" : "Deactivated"}
                  </Badge>
                </td>
                <td className="px-4 py-3 tabular-nums text-xs text-[var(--ink-secondary)]">
                  {m.joinedDate}
                </td>
                {canManage ? (
                  <td className="px-4 py-3 text-right">
                    <Button
                      type="button"
                      size="sm"
                      variant={m.isActive ? "ghost" : "secondary"}
                      disabled={isPending}
                      onClick={() =>
                        handleToggleActive(m.membershipId, !m.isActive)
                      }
                    >
                      {m.isActive ? "Deactivate" : "Reactivate"}
                    </Button>
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
