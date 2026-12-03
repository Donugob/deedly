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
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldLabel as Label, Input, Select } from "@/components/ui/input";
import type { NoticeWindowCalculation } from "@/lib/statutory-notices";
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
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showDraftForm, setShowDraftForm] = useState(false);
  const [servingNoticeId, setServingNoticeId] = useState<string | null>(null);
  const [waivingNoticeId, setWaivingNoticeId] = useState<string | null>(null);
  const [waiveReason, setWaiveReason] = useState("");
  const [draftType, setDraftType] = useState<SerializedNotice["noticeType"]>(
    calculation.requiresNoticeToQuit ? "NOTICE_TO_QUIT" : "SEVEN_DAY_INTENTION",
  );

  function defaultExpiryForType(type: SerializedNotice["noticeType"]) {
    if (type === "NOTICE_TO_QUIT") {
      return calculation.recommendedExpiryDate ?? "";
    }
    if (type === "SEVEN_DAY_INTENTION") {
      return "";
    }
    return calculation.recommendedExpiryDate ?? "";
  }

  function handleDraft(formData: FormData) {
    setError(null);
    setSuccess(null);
    startTransition(async () => {
      const res = await draftNoticeAction(formData);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setShowDraftForm(false);
      setSuccess("Notice draft created.");
      router.refresh();
    });
  }

  function handleVerify(noticeId: string, expiresDate: string | null) {
    setError(null);
    setSuccess(null);
    startTransition(async () => {
      const res = await verifyNoticeAction(
        noticeId,
        tenancyId,
        expiresDate ?? undefined,
      );
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSuccess("Notice verified by Counsel and cleared for service.");
      router.refresh();
    });
  }

  function handleServe(formData: FormData) {
    setError(null);
    setSuccess(null);
    startTransition(async () => {
      const res = await markNoticeServedAction(formData);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setServingNoticeId(null);
      setSuccess("Notice service logged and tenancy status updated.");
      router.refresh();
    });
  }

  function handleWaive(noticeId: string) {
    if (!waiveReason.trim()) {
      setError("A written reason is required to waive a statutory notice.");
      return;
    }
    setError(null);
    setSuccess(null);
    startTransition(async () => {
      const res = await waiveNoticeAction(
        noticeId,
        tenancyId,
        waiveReason.trim(),
        true,
      );
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setWaivingNoticeId(null);
      setWaiveReason("");
      setSuccess("Notice waived and recorded on the audit trail.");
      router.refresh();
    });
  }

  return (
    <section className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-3.5">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--ink-primary)]">
            <Gavel size={16} weight="regular" className="text-[var(--accent-chambers)]" />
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
            <Plus size={14} weight="regular" />
            {showDraftForm ? "Cancel draft" : "Draft notice"}
          </Button>
        ) : null}
      </div>

      {/* Statutory Calculation Breakdown Strip */}
      <div className="grid grid-cols-1 gap-px border-b border-[var(--border-hairline)] bg-[var(--border-hairline)] sm:grid-cols-3">
        <div className="bg-[var(--surface-canvas)] px-4 py-3">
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
        <div className="bg-[var(--surface-canvas)] px-4 py-3">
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
        <div className="bg-[var(--surface-canvas)] px-4 py-3">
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

      {error ? (
        <div className="border-b border-[var(--border-hairline)] bg-[var(--status-overdue-bg)] px-5 py-2.5 text-xs font-medium text-[var(--status-overdue-fg)]">
          {error}
        </div>
      ) : null}
      {success ? (
        <div className="border-b border-[var(--border-hairline)] bg-[var(--status-active-bg)] px-5 py-2.5 text-xs font-medium text-[var(--status-active-fg)]">
          {success}
        </div>
      ) : null}

      {/* Draft Notice Form */}
      {showDraftForm ? (
        <form
          action={handleDraft}
          className="space-y-4 border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-5"
        >
          <input type="hidden" name="tenancyId" value={tenancyId} />
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label htmlFor="noticeType">Notice type</Label>
              <Select
                id="noticeType"
                name="noticeType"
                value={draftType}
                onChange={(e) =>
                  setDraftType(e.target.value as SerializedNotice["noticeType"])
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
              <Label htmlFor="expiresDate">Proposed expiry date</Label>
              <Input
                id="expiresDate"
                name="expiresDate"
                type="date"
                key={draftType}
                defaultValue={defaultExpiryForType(draftType)}
              />
            </div>
            <div>
              <Label htmlFor="landlordInstructionRef">
                Landlord instruction ref
              </Label>
              <Input
                id="landlordInstructionRef"
                name="landlordInstructionRef"
                placeholder="e.g., Letter of 14 Jan 2026"
              />
            </div>
          </div>
          <div>
            <Label htmlFor="notes">Counsel / drafting notes (optional)</Label>
            <Input
              id="notes"
              name="notes"
              placeholder="Special lease clauses, arrears demand reference, or service instructions"
            />
          </div>
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowDraftForm(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={isPending}>
              {isPending ? "Creating draft..." : "Create draft notice"}
            </Button>
          </div>
        </form>
      ) : null}

      {/* Existing Notices List */}
      {notices.length === 0 ? (
        <p className="px-5 py-6 text-sm text-[var(--ink-secondary)]">
          No statutory notices or rent renewal demands have been drafted for this
          tenancy.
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
                      <Badge tone={statusTone(notice.status)}>
                        {notice.status}
                      </Badge>
                      {requiresVerification ? (
                        isVerified ? (
                          <Badge tone="active">
                            <span className="inline-flex items-center gap-1">
                              <SealCheck size={12} weight="fill" />
                              Verified by Counsel
                            </span>
                          </Badge>
                        ) : (
                          <Badge tone="watch">Awaiting Counsel verification</Badge>
                        )
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--ink-secondary)]">
                      {notice.expiresDate ? (
                        <span className="tabular-nums">
                          Expires: <strong className="font-medium text-[var(--ink-primary)]">{notice.expiresDate}</strong>
                        </span>
                      ) : null}
                      {notice.servedDate ? (
                        <span className="tabular-nums">
                          Served: <strong className="font-medium text-[var(--ink-primary)]">{notice.servedDate}</strong>
                          {notice.serviceMethod
                            ? ` via ${notice.serviceMethod.replaceAll("_", " ").toLowerCase()}`
                            : ""}
                          {notice.servedByName ? ` by ${notice.servedByName}` : ""}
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
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--surface-ledger)] px-2.5 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)]"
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
                        disabled={isPending}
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
                          servingNoticeId === notice.id ? "secondary" : "primary"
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

                    {(notice.status === "DRAFT" || notice.status === "SERVED") &&
                    canVerify ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={isPending}
                        onClick={() =>
                          setWaivingNoticeId((prev) =>
                            prev === notice.id ? null : notice.id,
                          )
                        }
                      >
                        <XCircle size={14} weight="regular" />
                        Waive
                      </Button>
                    ) : null}
                  </div>
                </div>

                {/* Mark Served Inline Form */}
                {servingNoticeId === notice.id ? (
                  <form
                    action={handleServe}
                    className="grid gap-3 rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3.5 sm:grid-cols-4"
                  >
                    <input type="hidden" name="noticeId" value={notice.id} />
                    <input type="hidden" name="tenancyId" value={tenancyId} />
                    <div>
                      <Label htmlFor={`servedDate-${notice.id}`}>Date served</Label>
                      <Input
                        id={`servedDate-${notice.id}`}
                        name="servedDate"
                        type="date"
                        required
                        defaultValue={todayIso}
                      />
                    </div>
                    <div>
                      <Label htmlFor={`expiresDate-${notice.id}`}>Expiry date</Label>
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
                      />
                    </div>
                    <div>
                      <Label htmlFor={`serviceMethod-${notice.id}`}>
                        Service method
                      </Label>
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
                      <Label htmlFor={`servedByName-${notice.id}`}>
                        Served by
                      </Label>
                      <Input
                        id={`servedByName-${notice.id}`}
                        name="servedByName"
                        required
                        defaultValue={defaultServerName}
                      />
                    </div>
                    <div className="flex justify-end gap-2 sm:col-span-4">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setServingNoticeId(null)}
                      >
                        Cancel
                      </Button>
                      <Button type="submit" size="sm" disabled={isPending}>
                        {isPending ? "Saving..." : "Confirm service"}
                      </Button>
                    </div>
                  </form>
                ) : null}

                {/* Waive Inline Form */}
                {waivingNoticeId === notice.id ? (
                  <div className="flex flex-wrap items-end gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3.5">
                    <div className="min-w-[240px] flex-1">
                      <Label htmlFor={`waiveReason-${notice.id}`}>
                        Reason for waiving notice
                      </Label>
                      <Input
                        id={`waiveReason-${notice.id}`}
                        value={waiveReason}
                        onChange={(e) => setWaiveReason(e.target.value)}
                        placeholder="e.g., Tenant settled arrears and landlord instructed renewal"
                      />
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setWaivingNoticeId(null);
                        setWaiveReason("");
                      }}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      disabled={isPending}
                      onClick={() => handleWaive(notice.id)}
                    >
                      Confirm waiver
                    </Button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
