"use client";

import {
  CheckCircle,
  FilePdf,
  Gavel,
  PaperPlaneTilt,
  Plus,
  SealCheck,
  WarningCircle,
  XCircle,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input, Select } from "@/components/ui/input";
import { ConfirmDialog, FIDUCIARY_EASE } from "@/components/ui/motion";
import { useToast } from "@/components/ui/toast";
import type { NoticeWindowCalculation } from "@/lib/statutory-notices";
import { useSubmitLock } from "@/lib/use-submit-lock";
import {
  draftNoticeAction,
  markNoticeServedAction,
  verifyNoticeAction,
  waiveNoticeAction,
} from "./actions";

export interface SerializedNotice {
  id: string;
  tenancyId: string;
  noticeType: "RENEWAL_DEMAND" | "NOTICE_TO_QUIT" | "SEVEN_DAY_INTENTION";
  status: "DRAFT" | "SERVED" | "EXPIRED" | "WAIVED" | "SUPERSEDED";
  landlordInstructionRef: string | null;
  servedDate: string | null;
  expiresDate: string | null;
  serviceMethod: string | null;
  servedByName: string | null;
  verifiedByCounselId: string | null;
  verifiedByCounselAt: string | null;
  waivedReason: string | null;
  notes: string | null;
  createdAt: string;
}

const NOTICE_TYPE_LABELS: Record<SerializedNotice["noticeType"], string> = {
  RENEWAL_DEMAND: "Rent renewal demand",
  NOTICE_TO_QUIT: "Statutory Notice to Quit (Stage 1)",
  SEVEN_DAY_INTENTION: "7-Day Notice of Owner's Intention (Stage 2)",
};

const SERVICE_METHODS = [
  { value: "PERSONAL", label: "Personal service" },
  { value: "SUBSTITUTED_PASTED", label: "Substituted (pasted on premises)" },
  { value: "COURIER", label: "Registered courier" },
  { value: "EMAIL_WHATSAPP", label: "Email / WhatsApp" },
  { value: "OTHER", label: "Other" },
] as const;

function statusTone(status: SerializedNotice["status"]) {
  switch (status) {
    case "SERVED":
      return "immediate" as const;
    case "EXPIRED":
      return "overdue" as const;
    case "DRAFT":
      return "watch" as const;
    case "WAIVED":
    case "SUPERSEDED":
      return "neutral" as const;
  }
}

export function NoticePanel({
  tenancyId,
  calculation,
  notices,
  canDraft,
  canVerify,
  canServe,
  todayIso,
  defaultServerName,
}: {
  tenancyId: string;
  calculation: NoticeWindowCalculation;
  notices: SerializedNotice[];
  canDraft: boolean;
  canVerify: boolean;
  canServe: boolean;
  todayIso: string;
  defaultServerName: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const { isBusy: isPending, acquire, release } = useSubmitLock();
  const [error, setError] = useState<string | null>(null);
  const [showDraftForm, setShowDraftForm] = useState(false);
  const [servingNoticeId, setServingNoticeId] = useState<string | null>(null);
  const [waivingNoticeId, setWaivingNoticeId] = useState<string | null>(null);
  const [waiveReason, setWaiveReason] = useState("");
  const [draftType, setDraftType] = useState<SerializedNotice["noticeType"]>(
    calculation.requiresNoticeToQuit ? "NOTICE_TO_QUIT" : "SEVEN_DAY_INTENTION",
  );

  function defaultExpiryForType(type: SerializedNotice["noticeType"]) {
    if (type === "SEVEN_DAY_INTENTION") return "";
    return calculation.recommendedExpiryDate ?? "";
  }

  async function handleDraft(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!acquire()) return;
    setError(null);
    const formData = new FormData(e.currentTarget);
    try {
      const res = await draftNoticeAction(formData);
      if (!res.ok) {
        setError(res.error);
        release();
        return;
      }
      setShowDraftForm(false);
      toast({
        title: "Notice draft created",
        description:
          "Download the draft PDF or verify as Counsel before service.",
      });
      release();
      router.refresh();
    } catch {
      setError("Network error while creating notice draft. Please try again.");
      release();
    }
  }

  async function handleVerify(noticeId: string, expiresDate: string | null) {
    if (!acquire()) return;
    setError(null);
    try {
      const res = await verifyNoticeAction(
        noticeId,
        tenancyId,
        expiresDate ?? undefined,
      );
      if (!res.ok) {
        setError(res.error);
        release();
        return;
      }
      toast({
        title: "Verified by Counsel",
        description: "The notice is now cleared for formal service.",
      });
      release();
      router.refresh();
    } catch {
      setError("Network error while verifying notice. Please try again.");
      release();
    }
  }

  async function handleServe(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!acquire()) return;
    setError(null);
    const formData = new FormData(e.currentTarget);
    try {
      const res = await markNoticeServedAction(formData);
      if (!res.ok) {
        setError(res.error);
        release();
        return;
      }
      setServingNoticeId(null);
      toast({
        title: "Notice service recorded",
        description: "Tenancy status updated to NOTICE_SERVED.",
      });
      release();
      router.refresh();
    } catch {
      setError("Network error while recording service. Please try again.");
      release();
    }
  }

  async function handleWaive() {
    if (!waivingNoticeId) return;
    if (!waiveReason.trim()) {
      setError("A written reason is required to waive a statutory notice.");
      return;
    }
    if (!acquire()) return;
    setError(null);
    const targetId = waivingNoticeId;
    try {
      const res = await waiveNoticeAction(
        targetId,
        tenancyId,
        waiveReason.trim(),
        true,
      );
      if (!res.ok) {
        setError(res.error);
        release();
        return;
      }
      setWaivingNoticeId(null);
      setWaiveReason("");
      toast({
        title: "Notice waived",
        description: "Waiver reason logged permanently on the audit trail.",
        tone: "info",
      });
      release();
      router.refresh();
    } catch {
      setError("Network error while waiving notice. Please try again.");
      release();
    }
  }

  return (
    <section className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-4">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--ink-primary)]">
            <Gavel
              size={16}
              weight="regular"
              className="text-[var(--accent-chambers)]"
            />
            Statutory notice engine &amp; recovery workflow
          </h2>
          <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
            {calculation.ruleSummary}
          </p>
        </div>
        {canDraft ? (
          <Button
            type="button"
            variant={showDraftForm ? "secondary" : "primary"}
            size="sm"
            onClick={() => {
              setShowDraftForm((prev) => !prev);
              setError(null);
            }}
          >
            <Plus size={14} weight="bold" />
            {showDraftForm ? "Cancel draft" : "Draft notice"}
          </Button>
        ) : null}
      </div>

      {/* Statutory Calculation Breakdown Strip */}
      <div className="grid grid-cols-1 gap-px border-b border-[var(--border-hairline)] bg-[var(--border-hairline)] sm:grid-cols-3">
        <div className="bg-[var(--surface-canvas)] px-4 py-3.5">
          <p className="text-[11px] text-[var(--ink-secondary)]">
            Latest Notice to Quit service cutoff
          </p>
          <p className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--ink-primary)]">
            {calculation.requiresNoticeToQuit
              ? (calculation.latestServiceDate ?? "N/A")
              : "Not required (Fixed-term)"}
          </p>
          {calculation.missedCurrentCycleWindow ? (
            <p className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-[var(--status-overdue-fg)]">
              <WarningCircle size={13} weight="fill" />
              Current cycle cutoff passed
              {calculation.nextAnniversaryLatestServiceDate
                ? ` — next cutoff ${calculation.nextAnniversaryLatestServiceDate}`
                : " — serve on rolling clear-period basis"}
            </p>
          ) : calculation.daysUntilCutoff !== null ? (
            <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
              {calculation.daysUntilCutoff} days remaining before cutoff
            </p>
          ) : null}
        </div>
        <div className="bg-[var(--surface-canvas)] px-4 py-3.5">
          <p className="text-[11px] text-[var(--ink-secondary)]">
            Recommended notice expiry date
          </p>
          <p className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--ink-primary)]">
            {calculation.recommendedExpiryDate ?? "Expires at end of term"}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
            Verify against express lease clauses before service
          </p>
        </div>
        <div className="bg-[var(--surface-canvas)] px-4 py-3.5">
          <p className="text-[11px] text-[var(--ink-secondary)]">
            Earliest Stage 2 (7-Day Intention) date
          </p>
          <p className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--ink-primary)]">
            {calculation.earliestSevenDayNoticeDate}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
            Served only after Stage 1 / fixed term expires
          </p>
        </div>
      </div>

      <AnimatePresence>
        {error ? (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden border-b border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)]"
          >
            <div className="flex items-start gap-2 px-5 py-2.5 text-xs font-medium text-[var(--status-overdue-fg)]">
              <WarningCircle size={15} weight="fill" className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Draft Notice Form */}
      <AnimatePresence initial={false}>
        {showDraftForm ? (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: FIDUCIARY_EASE }}
            className="overflow-hidden border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)]"
          >
            <form onSubmit={handleDraft} className="space-y-4 p-5">
              <fieldset
                disabled={isPending}
                className={`space-y-4 transition-opacity ${isPending ? "opacity-75" : ""}`}
              >
              <input type="hidden" name="tenancyId" value={tenancyId} />
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <FieldLabel htmlFor="noticeType">Notice type</FieldLabel>
                  <Select
                    id="noticeType"
                    name="noticeType"
                    value={draftType}
                    onChange={(e) =>
                      setDraftType(
                        e.target.value as SerializedNotice["noticeType"],
                      )
                    }
                  >
                    <option value="RENEWAL_DEMAND">Rent renewal demand</option>
                    {calculation.requiresNoticeToQuit ? (
                      <option value="NOTICE_TO_QUIT">
                        Statutory Notice to Quit (Stage 1)
                      </option>
                    ) : null}
                    <option value="SEVEN_DAY_INTENTION">
                      7-Day Notice of Owner&apos;s Intention (Stage 2)
                    </option>
                  </Select>
                </div>
                <div>
                  <FieldLabel htmlFor="expiresDate">
                    Proposed expiry date
                  </FieldLabel>
                  <Input
                    id="expiresDate"
                    name="expiresDate"
                    type="date"
                    key={draftType}
                    defaultValue={defaultExpiryForType(draftType)}
                    className="tabular-nums"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="landlordInstructionRef">
                    Landlord instruction ref
                  </FieldLabel>
                  <Input
                    id="landlordInstructionRef"
                    name="landlordInstructionRef"
                    placeholder="e.g., Letter of 14 Jan 2026"
                  />
                </div>
              </div>
              <div>
                <FieldLabel htmlFor="notes">
                  Counsel / drafting notes (optional)
                </FieldLabel>
                <Input
                  id="notes"
                  name="notes"
                  placeholder="Special lease clauses, arrears demand reference, or service instructions"
                />
              </div>
              </fieldset>
              <div className="flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowDraftForm(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" loading={isPending}>
                  {isPending ? "Creating draft..." : "Create draft notice"}
                </Button>
              </div>
            </form>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Existing Notices List */}
      {notices.length === 0 ? (
        <p className="px-5 py-6 text-sm text-[var(--ink-secondary)]">
          No statutory notices or rent renewal demands have been drafted for
          this tenancy.
        </p>
      ) : (
        <div className="divide-y divide-[var(--border-hairline)]">
          {notices.map((notice) => {
            const requiresVerification =
              notice.noticeType !== "RENEWAL_DEMAND";
            const isVerified = Boolean(notice.verifiedByCounselId);
            const canServeThis =
              canServe &&
              notice.status === "DRAFT" &&
              (!requiresVerification || isVerified);

            return (
              <div key={notice.id} className="space-y-3 px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--ink-primary)]">
                        {NOTICE_TYPE_LABELS[notice.noticeType]}
                      </span>
                      <Badge tone={statusTone(notice.status)} dot>
                        {notice.status}
                      </Badge>
                      {requiresVerification ? (
                        isVerified ? (
                          <Badge tone="brass">
                            <SealCheck size={12} weight="fill" />
                            Verified by Counsel
                          </Badge>
                        ) : (
                          <Badge tone="watch">
                            Awaiting Counsel verification
                          </Badge>
                        )
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--ink-secondary)]">
                      {notice.expiresDate ? (
                        <span className="tabular-nums">
                          Expires:{" "}
                          <strong className="font-medium text-[var(--ink-primary)]">
                            {notice.expiresDate}
                          </strong>
                        </span>
                      ) : null}
                      {notice.servedDate ? (
                        <span className="tabular-nums">
                          Served:{" "}
                          <strong className="font-medium text-[var(--ink-primary)]">
                            {notice.servedDate}
                          </strong>
                          {notice.serviceMethod
                            ? ` via ${notice.serviceMethod.replaceAll("_", " ").toLowerCase()}`
                            : ""}
                          {notice.servedByName
                            ? ` by ${notice.servedByName}`
                            : ""}
                        </span>
                      ) : null}
                      {notice.landlordInstructionRef ? (
                        <span>Ref: {notice.landlordInstructionRef}</span>
                      ) : null}
                    </div>
                    {notice.notes ? (
                      <p className="text-xs text-[var(--ink-secondary)]">
                        {notice.notes}
                      </p>
                    ) : null}
                    {notice.waivedReason ? (
                      <p className="text-xs text-[var(--ink-muted)]">
                        Waiver reason: {notice.waivedReason}
                      </p>
                    ) : null}
                  </div>

                  {/* Action Controls */}
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={`/api/notices/${notice.id}/pdf`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-ledger)] px-2.5 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
                    >
                      <FilePdf size={14} weight="regular" />
                      Download PDF
                    </a>

                    {notice.status === "DRAFT" &&
                    requiresVerification &&
                    !isVerified &&
                    canVerify ? (
                      <Button
                        type="button"
                        size="sm"
                        loading={isPending}
                        onClick={() =>
                          handleVerify(notice.id, notice.expiresDate)
                        }
                      >
                        <CheckCircle size={14} weight="regular" />
                        Verify as Counsel
                      </Button>
                    ) : null}

                    {canServeThis ? (
                      <Button
                        type="button"
                        size="sm"
                        variant={
                          servingNoticeId === notice.id
                            ? "secondary"
                            : "primary"
                        }
                        disabled={isPending}
                        onClick={() =>
                          setServingNoticeId((prev) =>
                            prev === notice.id ? null : notice.id,
                          )
                        }
                      >
                        <PaperPlaneTilt size={14} weight="regular" />
                        Log service
                      </Button>
                    ) : null}

                    {(notice.status === "DRAFT" ||
                      notice.status === "SERVED") &&
                    canVerify ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={isPending}
                        onClick={() => {
                          setWaiveReason("");
                          setWaivingNoticeId(notice.id);
                        }}
                      >
                        <XCircle size={14} weight="regular" />
                        Waive
                      </Button>
                    ) : null}
                  </div>
                </div>

                {/* Mark Served Inline Form */}
                <AnimatePresence initial={false}>
                  {servingNoticeId === notice.id ? (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2, ease: FIDUCIARY_EASE }}
                      className="overflow-hidden"
                    >
                      <form
                        onSubmit={handleServe}
                        className="space-y-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-4"
                      >
                        <fieldset
                          disabled={isPending}
                          className={`grid gap-3 transition-opacity sm:grid-cols-4 ${isPending ? "opacity-75" : ""}`}
                        >
                        <input
                          type="hidden"
                          name="noticeId"
                          value={notice.id}
                        />
                        <input
                          type="hidden"
                          name="tenancyId"
                          value={tenancyId}
                        />
                        <div>
                          <FieldLabel htmlFor={`servedDate-${notice.id}`}>
                            Date served
                          </FieldLabel>
                          <Input
                            id={`servedDate-${notice.id}`}
                            name="servedDate"
                            type="date"
                            required
                            defaultValue={todayIso}
                            className="tabular-nums"
                          />
                        </div>
                        <div>
                          <FieldLabel htmlFor={`expiresDate-${notice.id}`}>
                            Expiry date
                          </FieldLabel>
                          <Input
                            id={`expiresDate-${notice.id}`}
                            name="expiresDate"
                            type="date"
                            required
                            defaultValue={
                              notice.expiresDate ||
                              calculation.recommendedExpiryDate ||
                              todayIso
                            }
                            className="tabular-nums"
                          />
                        </div>
                        <div>
                          <FieldLabel htmlFor={`serviceMethod-${notice.id}`}>
                            Service method
                          </FieldLabel>
                          <Select
                            id={`serviceMethod-${notice.id}`}
                            name="serviceMethod"
                            defaultValue="PERSONAL"
                          >
                            {SERVICE_METHODS.map((m) => (
                              <option key={m.value} value={m.value}>
                                {m.label}
                              </option>
                            ))}
                          </Select>
                        </div>
                        <div>
                          <FieldLabel htmlFor={`servedByName-${notice.id}`}>
                            Served by
                          </FieldLabel>
                          <Input
                            id={`servedByName-${notice.id}`}
                            name="servedByName"
                            required
                            defaultValue={defaultServerName}
                          />
                        </div>
                        </fieldset>
                        <div className="flex justify-end gap-2">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={isPending}
                            onClick={() => setServingNoticeId(null)}
                          >
                            Cancel
                          </Button>
                          <Button type="submit" size="sm" loading={isPending}>
                            {isPending ? "Saving..." : "Confirm service"}
                          </Button>
                        </div>
                      </form>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      )}

      {/* Confirm Waiver Dialog */}
      <ConfirmDialog
        open={Boolean(waivingNoticeId)}
        onClose={() => {
          if (!isPending) {
            setWaivingNoticeId(null);
            setWaiveReason("");
          }
        }}
        title="Waive this statutory notice?"
        description="Waiving withdraws the notice, restores the tenancy to ACTIVE status, and records the landlord's instructions permanently on the audit log."
        confirmLabel="Confirm waiver"
        variant="danger"
        loading={isPending}
        confirmDisabled={!waiveReason.trim()}
        onConfirm={handleWaive}
      >
        <FieldLabel htmlFor="waive-notice-reason" required>
          Reason for waiving notice
        </FieldLabel>
        <Input
          id="waive-notice-reason"
          value={waiveReason}
          onChange={(e) => setWaiveReason(e.target.value)}
          placeholder="e.g., Tenant settled arrears and landlord instructed renewal"
        />
      </ConfirmDialog>
    </section>
  );
}
