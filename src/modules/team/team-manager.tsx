"use client";

import { UserPlus, WarningCircle } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input, Select } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/ui/motion";
import { useToast } from "@/components/ui/toast";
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
  const { toast } = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [deactivatingTarget, setDeactivatingTarget] =
    useState<TeamMemberRow | null>(null);

  function handleAdd(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const res = await addMemberAction(formData);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      const name = String(formData.get("fullName") || "Team member");
      formRef.current?.reset();
      toast({
        title: `${name} added to chamber`,
        description: "Role assigned and welcome instructions dispatched.",
      });
      router.refresh();
    });
  }

  function handleRoleChange(membershipId: string, newRole: ChamberRole) {
    setError(null);
    startTransition(async () => {
      const res = await updateMemberRoleAction(membershipId, newRole);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast({
        title: "Role updated",
        description: `Permission profile changed to ${newRole.charAt(0) + newRole.slice(1).toLowerCase()}.`,
      });
      router.refresh();
    });
  }

  function handleToggleActive(member: TeamMemberRow, nextActive: boolean) {
    setError(null);
    startTransition(async () => {
      const res = await toggleMemberActiveAction(
        member.membershipId,
        nextActive,
      );
      if (!res.ok) {
        setError(res.error);
        setDeactivatingTarget(null);
        return;
      }
      setDeactivatingTarget(null);
      toast({
        title: nextActive ? "Member reactivated" : "Member deactivated",
        description: nextActive
          ? `${member.fullName} can now sign in to the chamber.`
          : `${member.fullName}'s chamber access has been revoked.`,
        tone: nextActive ? "success" : "info",
      });
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <AnimatePresence>
        {error ? (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="flex items-start gap-2 rounded-lg border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-4 py-2.5 text-xs font-medium text-[var(--status-overdue-fg)]"
          >
            <WarningCircle size={15} weight="fill" className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {canManage ? (
        <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-5 shadow-[var(--shadow-card)]">
          <h2 className="mb-3.5 flex items-center gap-2 text-sm font-semibold text-[var(--ink-primary)]">
            <UserPlus
              size={16}
              weight="regular"
              className="text-[var(--accent-chambers)]"
            />
            Add chamber member
          </h2>
          <form
            ref={formRef}
            action={handleAdd}
            className="grid gap-4 sm:grid-cols-4"
          >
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
              <Button
                type="submit"
                loading={isPending}
                className="h-10 w-full"
              >
                {isPending ? "Adding..." : "Add member"}
              </Button>
            </div>
          </form>
        </section>
      ) : null}

      <section className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] shadow-[var(--shadow-card)]">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-xs font-medium text-[var(--ink-secondary)]">
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Added</th>
                {canManage ? (
                  <th className="px-4 py-3 text-right">Actions</th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {members.map((m) => (
                <tr key={m.membershipId}>
                  <td className="px-4 py-3.5">
                    <p className="font-medium text-[var(--ink-primary)]">
                      {m.fullName}
                      {m.userId === currentUserId ? (
                        <span className="ml-1.5 text-xs text-[var(--ink-muted)]">
                          (You)
                        </span>
                      ) : null}
                    </p>
                    <p className="text-xs text-[var(--ink-secondary)]">
                      {m.email}
                    </p>
                  </td>
                  <td className="px-4 py-3.5">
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
                        className="h-8.5 w-36 text-xs"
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
                  <td className="px-4 py-3.5">
                    <Badge tone={m.isActive ? "active" : "overdue"} dot>
                      {m.isActive ? "Active" : "Deactivated"}
                    </Badge>
                  </td>
                  <td className="px-4 py-3.5 tabular-nums text-xs text-[var(--ink-secondary)]">
                    {m.joinedDate}
                  </td>
                  {canManage ? (
                    <td className="px-4 py-3.5 text-right">
                      {m.isActive ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={isPending}
                          onClick={() => setDeactivatingTarget(m)}
                        >
                          Deactivate
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={isPending}
                          onClick={() => handleToggleActive(m, true)}
                        >
                          Reactivate
                        </Button>
                      )}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(deactivatingTarget)}
        onClose={() => {
          if (!isPending) setDeactivatingTarget(null);
        }}
        title={`Deactivate ${deactivatingTarget?.fullName ?? "member"}?`}
        description="They will immediately lose access to this chamber's portfolio, trust ledger, and private vault. Their historical audit records remain intact."
        confirmLabel="Deactivate member"
        variant="danger"
        loading={isPending}
        onConfirm={() => {
          if (deactivatingTarget) {
            handleToggleActive(deactivatingTarget, false);
          }
        }}
      />
    </div>
  );
}
