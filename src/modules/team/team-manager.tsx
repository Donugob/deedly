"use client";

import {
  CheckCircle,
  PaperPlaneTilt,
  Plus,
  UserPlus,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input, Select } from "@/components/ui/input";
import { ConfirmDialog, FIDUCIARY_EASE } from "@/components/ui/motion";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { useToast } from "@/components/ui/toast";
import { formatRole, ROLE_DESCRIPTIONS } from "@/lib/labels";
import { CHAMBER_ROLES, type ChamberRole } from "@/lib/rbac";
import { useSubmitLock } from "@/lib/use-submit-lock";
import {
  addMemberAction,
  cancelInviteAction,
  resendInviteAction,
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
  hasPassword: boolean;
  joinedDate: string;
}

interface InviteResultState {
  fullName: string;
  email: string;
  role: string;
  emailSent: boolean;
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
  const [addOpen, setAddOpen] = useState(false);
  const [addedMember, setAddedMember] = useState<InviteResultState | null>(
    null,
  );
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [deactivatingTarget, setDeactivatingTarget] =
    useState<TeamMemberRow | null>(null);
  const [cancellingTarget, setCancellingTarget] =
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
      setAddedMember({
        fullName: name,
        email,
        role,
        emailSent: res.data.emailSent,
      });
      toast({
        title: `${name} added to chamber`,
        description: res.data.emailSent
          ? "An email has been sent with instructions to access this chamber."
          : "Access saved. Configure SENDBYTE_API_KEY and click Resend invite to email them.",
      });
      release();
      router.refresh();
    } catch {
      setError("Network error while adding member. Please try again.");
      release();
    }
  }

  async function handleResendInvite(member: TeamMemberRow) {
    if (resendingId || isPending) return;
    setError(null);
    setResendingId(member.membershipId);
    try {
      const res = await resendInviteAction(member.membershipId);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast({
        title: res.data.emailSent
          ? `Invitation resent to ${res.data.fullName}`
          : "Email delivery not configured",
        description: res.data.emailSent
          ? `Ask ${res.data.fullName} to check ${res.data.email} (and spam folder) for the new 72-hour setup link.`
          : "Configure SENDBYTE_API_KEY in your environment to deliver invitation emails.",
        tone: res.data.emailSent ? "success" : "info",
      });
      router.refresh();
    } catch {
      setError("Network error while resending invitation. Please try again.");
    } finally {
      setResendingId(null);
    }
  }

  async function handleCancelInvite(member: TeamMemberRow) {
    if (!acquire()) return;
    setError(null);
    try {
      const res = await cancelInviteAction(member.membershipId);
      if (!res.ok) {
        setError(res.error);
        setCancellingTarget(null);
        release();
        return;
      }
      setCancellingTarget(null);
      toast({
        title: "Invitation cancelled",
        description: `Pending invite for ${member.fullName} has been removed and their setup link invalidated.`,
        tone: "info",
      });
      release();
      router.refresh();
    } catch {
      setError("Network error while cancelling invitation. Please try again.");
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
        description: `Permission profile changed to ${formatRole(newRole)}.`,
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
        title: nextActive ? "Member reactivated" : "Access revoked",
        description: nextActive
          ? `${member.fullName} can now sign in to the chamber.`
          : `${member.fullName}'s chamber access has been deactivated.`,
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
    <div className="space-y-5">
      <AnimatePresence>
        {error ? (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="flex items-start gap-2 rounded-lg border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-4 py-2.5 text-xs font-medium text-[var(--status-overdue-fg)]"
          >
            <WarningCircle
              size={15}
              weight="fill"
              className="mt-0.5 shrink-0"
            />
            <span>{error}</span>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
            Chamber roster ({members.length})
          </h2>
          <p className="text-xs text-[var(--ink-secondary)]">
            Invite colleagues, change access levels, or revoke access at any
            time.
          </p>
        </div>
        {canManage ? (
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => {
              setAddedMember(null);
              setError(null);
              setAddOpen(true);
            }}
          >
            <UserPlus size={15} weight="bold" />
            <span>Add team member</span>
          </Button>
        ) : null}
      </div>

      {/* Add Member Sheet (no raw invite link exposed to Principal) */}
      <ResponsiveSheet
        open={addOpen}
        onClose={() => {
          if (!isPending) setAddOpen(false);
        }}
        title="Add chamber team member"
        description="Invite a Principal, Associate, Clerk, or Accountant to this chamber."
        desktopVariant="modal"
        size="md"
        dismissible={!isPending}
      >
        <AnimatePresence mode="wait" initial={false}>
          {addedMember ? (
            <motion.div
              key="member-added"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: FIDUCIARY_EASE }}
              className="space-y-4"
            >
              <div className="flex items-start gap-2.5 rounded-lg border border-[var(--status-active-border)] bg-[var(--status-active-bg)] px-4 py-3.5">
                <CheckCircle
                  size={19}
                  weight="fill"
                  className="mt-0.5 shrink-0 text-[var(--status-active-fg)]"
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--status-active-fg)]">
                    {addedMember.fullName} added to chamber
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                    {addedMember.email} — Role: {formatRole(addedMember.role)}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--ink-primary)]">
                    {addedMember.emailSent
                      ? `We've sent an email to ${addedMember.email} with instructions to join your chamber. If they're new to Deedly, the email includes a 72-hour password setup link; existing Deedly users can sign in directly.`
                      : `Access saved, but email delivery is not configured yet (SENDBYTE_API_KEY). Once email is configured, click Resend invite next to their name to notify them.`}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-3">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setAddOpen(false)}
                >
                  Done
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => setAddedMember(null)}
                >
                  <Plus size={14} weight="bold" />
                  Add another
                </Button>
              </div>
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
              className="space-y-4"
            >
              <fieldset
                disabled={isPending}
                className={`space-y-4 transition-opacity ${isPending ? "opacity-75" : ""}`}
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
                    Access level
                  </FieldLabel>
                  <Select id="tm-role" name="role" defaultValue="ASSOCIATE">
                    {CHAMBER_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {formatRole(r)}
                      </option>
                    ))}
                  </Select>
                </div>
              </fieldset>

              <div className="space-y-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3 text-xs text-[var(--ink-secondary)]">
                {CHAMBER_ROLES.map((r) => (
                  <p key={r}>
                    <strong className="font-semibold text-[var(--ink-primary)]">
                      {formatRole(r)}:
                    </strong>{" "}
                    {ROLE_DESCRIPTIONS[r]}
                  </p>
                ))}
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={isPending}
                  onClick={() => setAddOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" loading={isPending}>
                  {isPending ? "Sending invite..." : "Send invitation"}
                </Button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </ResponsiveSheet>

      {/* Mobile Grouped Inset List */}
      <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] md:hidden">
        {members.map((m) => {
          const isPendingInvite = m.isActive && !m.hasPassword;
          return (
            <div key={m.membershipId} className="space-y-3 px-4 py-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                    {m.fullName}
                    {m.userId === currentUserId ? (
                      <span className="ml-1 text-xs font-normal text-[var(--ink-muted)]">
                        (You)
                      </span>
                    ) : null}
                  </p>
                  <p className="truncate text-xs text-[var(--ink-secondary)]">
                    {m.email}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <Badge tone={m.isActive ? "active" : "overdue"} dot>
                    {m.isActive ? "Active" : "Revoked"}
                  </Badge>
                  {isPendingInvite ? (
                    <Badge tone="brass">Invite pending</Badge>
                  ) : null}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2.5">
                {canManage ? (
                  <Select
                    aria-label={`Access level for ${m.fullName}`}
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
                        {formatRole(r)}
                      </option>
                    ))}
                  </Select>
                ) : (
                  <Badge tone="neutral">{formatRole(m.role)}</Badge>
                )}
                {canManage ? (
                  <div className="flex items-center gap-1.5">
                    {isPendingInvite ? (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          loading={resendingId === m.membershipId}
                          disabled={isPending || Boolean(resendingId)}
                          onClick={() => handleResendInvite(m)}
                        >
                          <PaperPlaneTilt size={13} weight="regular" />
                          <span>Resend</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={isPending}
                          onClick={() => setCancellingTarget(m)}
                        >
                          <X size={13} weight="bold" />
                          <span>Cancel</span>
                        </Button>
                      </>
                    ) : m.isActive ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={isPending}
                        onClick={() => setDeactivatingTarget(m)}
                      >
                        Revoke access
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={isPending}
                        onClick={() => handleToggleActive(m, true)}
                      >
                        Restore access
                      </Button>
                    )}
                  </div>
                ) : (
                  <span className="text-xs text-[var(--ink-muted)]">
                    Added {m.joinedDate}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop Table */}
      <section className="hidden overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] md:block">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-xs font-medium text-[var(--ink-secondary)]">
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Access level</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Added</th>
                {canManage ? (
                  <th className="px-4 py-3 text-right">Actions</th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {members.map((m) => {
                const isPendingInvite = m.isActive && !m.hasPassword;
                return (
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
                          className="h-8.5 w-40 text-xs"
                        >
                          {CHAMBER_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {formatRole(r)}
                            </option>
                          ))}
                        </Select>
                      ) : (
                        <Badge tone="neutral">{formatRole(m.role)}</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={m.isActive ? "active" : "overdue"} dot>
                          {m.isActive ? "Active" : "Revoked"}
                        </Badge>
                        {isPendingInvite ? (
                          <Badge tone="brass">Invite pending</Badge>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 tabular-nums text-xs text-[var(--ink-secondary)]">
                      {m.joinedDate}
                    </td>
                    {canManage ? (
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {isPendingInvite ? (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                loading={resendingId === m.membershipId}
                                disabled={isPending || Boolean(resendingId)}
                                onClick={() => handleResendInvite(m)}
                              >
                                <PaperPlaneTilt size={13} weight="regular" />
                                <span>Resend invite</span>
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                disabled={isPending}
                                onClick={() => setCancellingTarget(m)}
                              >
                                Cancel invite
                              </Button>
                            </>
                          ) : m.isActive ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={isPending}
                              onClick={() => setDeactivatingTarget(m)}
                            >
                              Revoke access
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              disabled={isPending}
                              onClick={() => handleToggleActive(m, true)}
                            >
                              Restore access
                            </Button>
                          )}
                        </div>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Revoke Access Confirmation */}
      <ConfirmDialog
        open={Boolean(deactivatingTarget)}
        onClose={() => {
          if (!isPending) setDeactivatingTarget(null);
        }}
        title={`Revoke access for ${deactivatingTarget?.fullName ?? "member"}?`}
        description="They will immediately lose access to this chamber's portfolio, trust ledger, and private vault. Their historical audit records remain permanently intact, and you can restore their access anytime."
        confirmLabel="Revoke access"
        variant="danger"
        loading={isPending}
        onConfirm={() => {
          if (deactivatingTarget) {
            handleToggleActive(deactivatingTarget, false);
          }
        }}
      />

      {/* Cancel Pending Invite Confirmation */}
      <ConfirmDialog
        open={Boolean(cancellingTarget)}
        onClose={() => {
          if (!isPending) setCancellingTarget(null);
        }}
        title={`Cancel invite for ${cancellingTarget?.fullName ?? "member"}?`}
        description="Their pending membership will be removed and their emailed password setup link will immediately stop working."
        confirmLabel="Cancel invitation"
        variant="danger"
        loading={isPending}
        onConfirm={() => {
          if (cancellingTarget) {
            handleCancelInvite(cancellingTarget);
          }
        }}
      />
    </div>
  );
}
