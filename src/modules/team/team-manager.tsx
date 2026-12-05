"use client";

import { CheckCircle, Plus, UserPlus, WarningCircle } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input, Select } from "@/components/ui/input";
import { ConfirmDialog, FIDUCIARY_EASE } from "@/components/ui/motion";
import { useToast } from "@/components/ui/toast";
import { CHAMBER_ROLES, type ChamberRole } from "@/lib/rbac";
import { useSubmitLock } from "@/lib/use-submit-lock";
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
  const { isBusy: isPending, acquire, release } = useSubmitLock();
  const [error, setError] = useState<string | null>(null);
  const [addedMember, setAddedMember] = useState<{
    fullName: string;
    email: string;
    role: string;
  } | null>(null);
  const [deactivatingTarget, setDeactivatingTarget] =
    useState<TeamMemberRow | null>(null);

  async function handleAdd(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!acquire()) return;
    setError(null);
    const formData = new FormData(e.currentTarget);
    const name = String(formData.get("fullName") || "Team member").trim();
    const email = String(formData.get("email") || "").trim();
    const role = String(formData.get("role") || "ASSOCIATE");
    try {
      const res = await addMemberAction(formData);
      if (!res.ok) {
        setError(res.error);
        release();
        return;
      }
      formRef.current?.reset();
      setAddedMember({ fullName: name, email, role });
      toast({
        title: `${name} added to chamber`,
        description: "Role assigned and welcome instructions dispatched.",
      });
      release();
      router.refresh();
    } catch {
      setError("Network error while adding member. Please try again.");
      release();
    }
  }

  async function handleRoleChange(membershipId: string, newRole: ChamberRole) {
    if (!acquire()) return;
    setError(null);
    try {
      const res = await updateMemberRoleAction(membershipId, newRole);
      if (!res.ok) {
        setError(res.error);
        release();
        return;
      }
      toast({
        title: "Role updated",
        description: `Permission profile changed to ${newRole.charAt(0) + newRole.slice(1).toLowerCase()}.`,
      });
      release();
      router.refresh();
    } catch {
      setError("Network error while updating role. Please try again.");
      release();
    }
  }

  async function handleToggleActive(member: TeamMemberRow, nextActive: boolean) {
    if (!acquire()) return;
    setError(null);
    try {
      const res = await toggleMemberActiveAction(
        member.membershipId,
        nextActive,
      );
      if (!res.ok) {
        setError(res.error);
        setDeactivatingTarget(null);
        release();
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
      release();
      router.refresh();
    } catch {
      setError("Network error while updating member status. Please try again.");
      release();
    }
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
          <AnimatePresence mode="wait" initial={false}>
            {addedMember ? (
              <motion.div
                key="member-added"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: FIDUCIARY_EASE }}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--status-active-border)] bg-[var(--status-active-bg)] px-4 py-3"
              >
                <div className="flex items-start gap-2.5">
                  <CheckCircle
                    size={18}
                    weight="fill"
                    className="mt-0.5 shrink-0 text-[var(--status-active-fg)]"
                  />
                  <div>
                    <p className="text-sm font-semibold text-[var(--status-active-fg)]">
                      {addedMember.fullName} added to chamber
                    </p>
                    <p className="text-xs text-[var(--ink-secondary)]">
                      {addedMember.email} · Role:{" "}
                      {addedMember.role.charAt(0) +
                        addedMember.role.slice(1).toLowerCase()}
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setAddedMember(null)}
                >
                  <Plus size={14} weight="bold" />
                  Add another member
                </Button>
              </motion.div>
            ) : (
              <motion.form
                key="member-form"
                ref={formRef}
                onSubmit={handleAdd}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: FIDUCIARY_EASE }}
              >
                <fieldset
                  disabled={isPending}
                  className={`grid gap-4 transition-opacity sm:grid-cols-4 ${isPending ? "opacity-75" : ""}`}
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
                </fieldset>
              </motion.form>
            )}
          </AnimatePresence>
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
