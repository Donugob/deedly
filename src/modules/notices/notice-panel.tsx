"use client";

import {
  ArrowCounterClockwise,
  CheckCircle,
  Eye,
  FilePdf,
  Gavel,
  PaperPlaneTilt,
  PencilSimple,
  Plus,
  SealCheck,
  WarningCircle,
  XCircle,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { WhatsAppShareButton } from "@/components/domain/whatsapp-share-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input, Select, Textarea } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/ui/motion";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { useToast } from "@/components/ui/toast";
import { formatDisplayDate, formatLongDate } from "@/lib/dates";
import { formatNoticeStatus, formatServiceMethod } from "@/lib/labels";
import {
  generateDefaultNoticeBody,
  getNoticeHeading,
  splitNoticeBodyParagraphs,
} from "@/lib/notice-templates";
import type { NoticeWindowCalculation } from "@/lib/statutory-notices";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { buildRenewalWhatsAppText } from "@/lib/whatsapp";
import {
  draftNoticeAction,
  markNoticeServedAction,
  updateNoticeDraftAction,
  waiveNoticeAction,
} from "./actions";

export interface SerializedNotice {
  id: string;
  tenancyId: string;
  noticeType: "RENEWAL_DEMAND" | "NOTICE_TO_QUIT" | "SEVEN_DAY_INTENTION";
  status: "DRAFT" | "SERVED" | "EXPIRED" | "WAIVED" | "SUPERSEDED";
  landlordInstructionRef: string | null;
  issuedDate: string | null;
  servedDate: string | null;
  expiresDate: string | null;
  serviceMethod: string | null;
  servedByName: string | null;
  draftedByName?: string | null;
  verifiedByCounselId: string | null;
  verifiedByCounselAt: string | null;
  verifiedByName?: string | null;
  customBody: string | null;
  waivedReason: string | null;
  notes: string | null;
  createdAt: string;
}

export interface NoticeLetterContext {
  chamberName: string;
  landlordName: string;
  tenantName: string;
  propertyTitle: string;
  propertyAddress: string;
  unitLabel: string;
  tenancyType: string;
  jurisdictionState: string;
  agreedRentFormatted: string;
}

const NOTICE_TYPE_LABELS: Record<SerializedNotice["noticeType"], string> = {
  RENEWAL_DEMAND: "Rent renewal reminder",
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
  defaultOpenDraft = false,
  defaultReviewNoticeId = null,
  noticeContext,
  whatsappContext,
}: {
  tenancyId: string;
  calculation: NoticeWindowCalculation;
  notices: SerializedNotice[];
  canDraft: boolean;
  canVerify: boolean;
  canServe: boolean;
  todayIso: string;
  defaultServerName: string;
  defaultOpenDraft?: boolean;
  defaultReviewNoticeId?: string | null;
  noticeContext: NoticeLetterContext;
  whatsappContext?: {
    chamberName: string;
    tenantName: string;
    tenantPhone: string;
    propertyTitle: string;
    unitLabel: string;
    agreedRentFormatted: string;
  };
}) {
  const router = useRouter();
  const { toast } = useToast();
  const { isBusy: isPending, acquire, release } = useSubmitLock();
  const [error, setError] = useState<string | null>(null);

  // Prepare Notice Sheet state
  const [draftOpen, setDraftOpen] = useState(defaultOpenDraft && canDraft);
  const [draftType, setDraftType] = useState<SerializedNotice["noticeType"]>(
    calculation.requiresNoticeToQuit ? "NOTICE_TO_QUIT" : "SEVEN_DAY_INTENTION",
  );
  const [draftIssuedDate, setDraftIssuedDate] = useState(todayIso);
  const [draftExpiresDate, setDraftExpiresDate] = useState(
    calculation.recommendedExpiryDate ?? "",
  );
  const [draftRef, setDraftRef] = useState("");
  const [draftNotes, setDraftNotes] = useState("");
  const [draftBody, setDraftBody] = useState("");
  const [draftBodyTouched, setDraftBodyTouched] = useState(false);
  const [createdRenewalResult, setCreatedRenewalResult] = useState<{
    id: string;
    expiresDate: string | null;
  } | null>(null);

  // Review & Edit Notice Sheet state
  const [reviewingNoticeId, setReviewingNoticeId] = useState<string | null>(
    () =>
      defaultReviewNoticeId &&
      notices.some((n) => n.id === defaultReviewNoticeId)
        ? defaultReviewNoticeId
        : null,
  );
  const [editIssuedDate, setEditIssuedDate] = useState(todayIso);
  const [editExpiresDate, setEditExpiresDate] = useState("");
  const [editRef, setEditRef] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editBody, setEditBody] = useState("");
  const [editError, setEditError] = useState<string | null>(null);

  // Log Service Sheet state
  const [servingNoticeId, setServingNoticeId] = useState<string | null>(null);
  const [serveError, setServeError] = useState<string | null>(null);

  // Cancel / Withdraw Dialog state
  const [waivingNoticeId, setWaivingNoticeId] = useState<string | null>(null);
  const [waiveReason, setWaiveReason] = useState("");

  const reviewingNotice = useMemo(
    () => notices.find((n) => n.id === reviewingNoticeId) ?? null,
    [notices, reviewingNoticeId],
  );
  const servingNotice = useMemo(
    () => notices.find((n) => n.id === servingNoticeId) ?? null,
    [notices, servingNoticeId],
  );
  const waivingNotice = useMemo(
    () => notices.find((n) => n.id === waivingNoticeId) ?? null,
    [notices, waivingNoticeId],
  );

  function computeTemplateBody(
    type: SerializedNotice["noticeType"],
    expiresIso: string,
  ) {
    const formattedExpiry = expiresIso
      ? formatLongDate(expiresIso)
      : calculation.recommendedExpiryDate
        ? formatLongDate(calculation.recommendedExpiryDate)
        : "the applicable expiry date";
    return generateDefaultNoticeBody({
      noticeType: type,
      chamberName: noticeContext.chamberName,
      landlordName: noticeContext.landlordName,
      tenantName: noticeContext.tenantName,
      propertyTitle: noticeContext.propertyTitle,
      propertyAddress: noticeContext.propertyAddress,
      unitLabel: noticeContext.unitLabel,
      tenancyType: noticeContext.tenancyType,
      jurisdictionState: noticeContext.jurisdictionState,
      expiresDateFormatted: formattedExpiry,
      agreedRentFormatted: noticeContext.agreedRentFormatted,
    });
  }

  function defaultExpiryForType(type: SerializedNotice["noticeType"]) {
    if (type === "SEVEN_DAY_INTENTION") return "";
    return calculation.recommendedExpiryDate ?? "";
  }

  // Keep draft body synced with template until the user manually edits it
  useEffect(() => {
    if (!draftOpen || draftBodyTouched) return;
    setDraftBody(computeTemplateBody(draftType, draftExpiresDate));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftOpen, draftType, draftExpiresDate, draftBodyTouched]);

  // Populate edit sheet whenever a notice is opened for review/edit
  useEffect(() => {
    if (!reviewingNotice) return;
    setEditError(null);
    setEditIssuedDate(reviewingNotice.issuedDate || todayIso);
    const exp =
      reviewingNotice.expiresDate ||
      (reviewingNotice.noticeType === "SEVEN_DAY_INTENTION"
        ? ""
        : calculation.recommendedExpiryDate || "");
    setEditExpiresDate(exp);
    setEditRef(reviewingNotice.landlordInstructionRef || "");
    setEditNotes(reviewingNotice.notes || "");
    setEditBody(
      reviewingNotice.customBody?.trim()
        ? reviewingNotice.customBody
        : computeTemplateBody(reviewingNotice.noticeType, exp),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reviewingNotice?.id]);

  function openNewDraftSheet() {
    const initialType: SerializedNotice["noticeType"] =
      calculation.requiresNoticeToQuit ? "NOTICE_TO_QUIT" : "SEVEN_DAY_INTENTION";
    const initialExpiry = defaultExpiryForType(initialType);
    setError(null);
    setCreatedRenewalResult(null);
    setDraftType(initialType);
    setDraftIssuedDate(todayIso);
    setDraftExpiresDate(initialExpiry);
    setDraftRef("");
    setDraftNotes("");
    setDraftBodyTouched(false);
    setDraftBody(computeTemplateBody(initialType, initialExpiry));
    setDraftOpen(true);
  }

  async function submitDraft(approveImmediately: boolean) {
    if (!acquire()) return;
    setError(null);

    const formData = new FormData();
    formData.set("tenancyId", tenancyId);
    formData.set("noticeType", draftType);
    formData.set("issuedDate", draftIssuedDate);
    formData.set("expiresDate", draftExpiresDate);
    formData.set("landlordInstructionRef", draftRef);
    formData.set("notes", draftNotes);
    formData.set("customBody", draftBody);
    formData.set("approveImmediately", approveImmediately ? "true" : "false");

    try {
      const res = await draftNoticeAction(formData);
      if (!res.ok) {
        setError(res.error);
        release();
        return;
      }

      if (draftType === "RENEWAL_DEMAND" && res.data?.id) {
        setCreatedRenewalResult({
          id: res.data.id,
          expiresDate: draftExpiresDate || null,
        });
        toast({
          title: "Renewal reminder ready",
          description: "Download the PDF or share on WhatsApp right away.",
        });
        release();
        router.refresh();
        return;
      }

      setDraftOpen(false);
      toast({
        title: res.data?.approved
          ? "Notice approved & saved"
          : "Notice draft saved",
        description: res.data?.approved
          ? "Ready to download as PDF or log service."
          : "Sent to Counsel for review and approval before service.",
      });
      release();
      router.refresh();
    } catch {
      setError("Network error while saving notice. Please try again.");
      release();
    }
  }

  async function submitEdit(approveNow: boolean) {
    if (!reviewingNotice) return;
    if (!acquire()) return;
    setEditError(null);

    const formData = new FormData();
    formData.set("noticeId", reviewingNotice.id);
    formData.set("tenancyId", tenancyId);
    formData.set("issuedDate", editIssuedDate);
    formData.set("expiresDate", editExpiresDate);
    formData.set("landlordInstructionRef", editRef);
    formData.set("notes", editNotes);
    formData.set("customBody", editBody);
    formData.set("approveNow", approveNow ? "true" : "false");

    try {
      const res = await updateNoticeDraftAction(formData);
      if (!res.ok) {
        setEditError(res.error);
        release();
        return;
      }

      setReviewingNoticeId(null);
      toast({
        title: approveNow
          ? "Notice approved by Counsel"
          : "Notice draft updated",
        description: approveNow
          ? "Changes saved and cleared for formal service."
          : "Your updates to the draft have been saved.",
      });
      release();
      router.refresh();
    } catch {
      setEditError("Network error while updating notice. Please try again.");
      release();
    }
  }

  async function handleServe(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!acquire()) return;
    setServeError(null);
    const formData = new FormData(e.currentTarget);
    try {
      const res = await markNoticeServedAction(formData);
      if (!res.ok) {
        setServeError(res.error);
        release();
        return;
      }
      setServingNoticeId(null);
      toast({
        title: "Notice service recorded",
        description:
          servingNotice?.noticeType === "RENEWAL_DEMAND"
            ? "Delivery details saved to the tenancy record."
            : 'Tenancy marked as "Notice served".',
      });
      release();
      router.refresh();
    } catch {
      setServeError("Network error while recording service. Please try again.");
      release();
    }
  }

  async function handleWaive() {
    if (!waivingNotice) return;
    if (waiveReason.trim().length < 5) {
      setError("Please enter a brief reason (at least 5 characters).");
      return;
    }
    if (!acquire()) return;
    setError(null);
    const isDraft = waivingNotice.status === "DRAFT";
    try {
      const res = await waiveNoticeAction(
        waivingNotice.id,
        tenancyId,
        waiveReason.trim(),
        !isDraft,
      );
      if (!res.ok) {
        setError(res.error);
        release();
        return;
      }
      setWaivingNoticeId(null);
      setWaiveReason("");
      toast({
        title: isDraft ? "Draft notice cancelled" : "Notice withdrawn",
        description: isDraft
          ? "The draft has been cancelled and logged."
          : "Notice withdrawn, tenancy returned to Active status, and reason recorded.",
        tone: "info",
      });
      release();
      router.refresh();
    } catch {
      setError("Network error while updating notice. Please try again.");
      release();
    }
  }

  const isReviewEditable =
    Boolean(reviewingNotice) &&
    reviewingNotice?.status === "DRAFT" &&
    (canDraft || canVerify);

  const reviewRequiresApproval =
    Boolean(reviewingNotice) &&
    reviewingNotice?.noticeType !== "RENEWAL_DEMAND";

  const reviewIsApproved = Boolean(reviewingNotice?.verifiedByCounselId);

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
            Statutory notices &amp; renewal reminders
          </h2>
          <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
            {calculation.ruleSummary}
          </p>
        </div>
        {canDraft ? (
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={openNewDraftSheet}
          >
            <Plus size={14} weight="bold" />
            Prepare notice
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
              ? formatDisplayDate(calculation.latestServiceDate)
              : "Not required (Fixed-term)"}
          </p>
          {calculation.missedCurrentCycleWindow ? (
            <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-[var(--status-overdue-fg)]">
              <WarningCircle size={13} weight="fill" />
              Current cycle cutoff passed
              {calculation.nextAnniversaryLatestServiceDate
                ? ` — next cutoff ${formatDisplayDate(calculation.nextAnniversaryLatestServiceDate)}`
                : " — serve on rolling clear-period basis"}
            </p>
          ) : calculation.daysUntilCutoff !== null ? (
            <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
              {calculation.daysUntilCutoff} days remaining before cutoff
            </p>
          ) : null}
        </div>
        <div className="bg-[var(--surface-canvas)] px-4 py-3.5">
          <p className="text-xs text-[var(--ink-secondary)]">
            Recommended notice expiry date
          </p>
          <p className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--ink-primary)]">
            {calculation.recommendedExpiryDate
              ? formatDisplayDate(calculation.recommendedExpiryDate)
              : "Expires at end of term"}
          </p>
          <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
            Verify against express lease clauses before service
          </p>
        </div>
        <div className="bg-[var(--surface-canvas)] px-4 py-3.5">
          <p className="text-xs text-[var(--ink-secondary)]">
            Earliest Stage 2 (7-Day Intention) date
          </p>
          <p className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--ink-primary)]">
            {formatDisplayDate(calculation.earliestSevenDayNoticeDate)}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
            Served only after Stage 1 / fixed term expires
          </p>
        </div>
      </div>

      <AnimatePresence>
        {error && !draftOpen ? (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden border-b border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)]"
          >
            <div className="flex items-start gap-2 px-5 py-2.5 text-xs font-medium text-[var(--status-overdue-fg)]">
              <WarningCircle
                size={15}
                weight="fill"
                className="mt-0.5 shrink-0"
              />
              <span>{error}</span>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Existing Notices List */}
      {notices.length === 0 ? (
        <p className="px-5 py-6 text-sm text-[var(--ink-secondary)]">
          No statutory notices or rent renewal reminders have been prepared for
          this tenancy yet.
        </p>
      ) : (
        <div className="divide-y divide-[var(--border-hairline)]">
          {notices.map((notice) => {
            const requiresApproval = notice.noticeType !== "RENEWAL_DEMAND";
            const isApproved = Boolean(notice.verifiedByCounselId);
            const canServeThis =
              canServe &&
              notice.status === "DRAFT" &&
              (!requiresApproval || isApproved);
            const canCancelDraft =
              notice.status === "DRAFT" && (canDraft || canVerify);
            const canWithdrawServed = notice.status === "SERVED" && canVerify;

            return (
              <div key={notice.id} className="space-y-3 px-5 py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--ink-primary)]">
                        {NOTICE_TYPE_LABELS[notice.noticeType]}
                      </span>
                      <Badge tone={statusTone(notice.status)} dot>
                        {formatNoticeStatus(notice.status)}
                      </Badge>
                      {requiresApproval ? (
                        isApproved ? (
                          <Badge tone="brass">
                            <SealCheck size={12} weight="fill" />
                            Approved by Counsel
                          </Badge>
                        ) : (
                          <Badge tone="watch">Needs Counsel approval</Badge>
                        )
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--ink-secondary)]">
                      {notice.expiresDate ? (
                        <span className="tabular-nums">
                          Expires:{" "}
                          <strong className="font-medium text-[var(--ink-primary)]">
                            {formatDisplayDate(notice.expiresDate)}
                          </strong>
                        </span>
                      ) : null}
                      {notice.servedDate ? (
                        <span className="tabular-nums">
                          Served:{" "}
                          <strong className="font-medium text-[var(--ink-primary)]">
                            {formatDisplayDate(notice.servedDate)}
                          </strong>
                          {notice.serviceMethod
                            ? ` via ${formatServiceMethod(notice.serviceMethod).toLowerCase()}`
                            : ""}
                          {notice.servedByName
                            ? ` by ${notice.servedByName}`
                            : ""}
                        </span>
                      ) : null}
                      {notice.draftedByName ? (
                        <span>Drafted by {notice.draftedByName}</span>
                      ) : null}
                      {notice.landlordInstructionRef ? (
                        <span>Ref: {notice.landlordInstructionRef}</span>
                      ) : null}
                    </div>
                    {notice.status === "DRAFT" &&
                    requiresApproval &&
                    !isApproved &&
                    !canVerify ? (
                      <p className="rounded-lg border border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)] px-2.5 py-1.5 text-xs text-[var(--ink-primary)]">
                        Waiting for Counsel review — a Principal or Associate
                        will read, edit if needed, and approve this draft before
                        service.
                      </p>
                    ) : null}
                    {notice.notes ? (
                      <p className="text-xs text-[var(--ink-secondary)]">
                        Note: {notice.notes}
                      </p>
                    ) : null}
                    {notice.waivedReason ? (
                      <p className="text-xs text-[var(--ink-muted)]">
                        Reason: {notice.waivedReason}
                      </p>
                    ) : null}
                  </div>

                  {/* Action Controls */}
                  <div className="flex flex-wrap items-center gap-2">
                    {notice.status === "DRAFT" &&
                    requiresApproval &&
                    !isApproved &&
                    canVerify ? (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setReviewingNoticeId(notice.id)}
                      >
                        <CheckCircle size={14} weight="regular" />
                        Review &amp; approve
                      </Button>
                    ) : notice.status === "DRAFT" && (canDraft || canVerify) ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => setReviewingNoticeId(notice.id)}
                      >
                        <PencilSimple size={14} weight="regular" />
                        Edit draft
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => setReviewingNoticeId(notice.id)}
                      >
                        <Eye size={14} weight="regular" />
                        View letter
                      </Button>
                    )}

                    <a
                      href={`/api/notices/${notice.id}/pdf`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-ledger)] px-2.5 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
                    >
                      <FilePdf size={14} weight="regular" />
                      Download PDF
                    </a>

                    {notice.noticeType === "RENEWAL_DEMAND" &&
                    whatsappContext ? (
                      <WhatsAppShareButton
                        phone={whatsappContext.tenantPhone}
                        label="WhatsApp reminder"
                        text={buildRenewalWhatsAppText({
                          chamberName: whatsappContext.chamberName,
                          tenantName: whatsappContext.tenantName,
                          unitLabel: whatsappContext.unitLabel,
                          propertyTitle: whatsappContext.propertyTitle,
                          expiresDate: notice.expiresDate,
                          agreedRentFormatted:
                            whatsappContext.agreedRentFormatted,
                        })}
                      />
                    ) : null}

                    {canServeThis ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="primary"
                        disabled={isPending}
                        onClick={() => {
                          setServeError(null);
                          setServingNoticeId(notice.id);
                        }}
                      >
                        <PaperPlaneTilt size={14} weight="regular" />
                        Log service
                      </Button>
                    ) : null}

                    {canCancelDraft ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={isPending}
                        onClick={() => {
                          setWaiveReason("");
                          setError(null);
                          setWaivingNoticeId(notice.id);
                        }}
                      >
                        <XCircle size={14} weight="regular" />
                        Cancel draft
                      </Button>
                    ) : canWithdrawServed ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={isPending}
                        onClick={() => {
                          setWaiveReason("");
                          setError(null);
                          setWaivingNoticeId(notice.id);
                        }}
                      >
                        <XCircle size={14} weight="regular" />
                        Withdraw notice
                      </Button>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 1. Prepare Notice Sheet */}
      <ResponsiveSheet
        open={draftOpen}
        onClose={() => {
          if (!isPending) {
            setDraftOpen(false);
            setCreatedRenewalResult(null);
          }
        }}
        title={
          createdRenewalResult
            ? "Renewal reminder saved"
            : "Prepare statutory notice"
        }
        description={
          createdRenewalResult
            ? "Share the reminder with the tenant via WhatsApp or download the formal letterhead PDF."
            : canVerify
              ? "Review the statutory dates and wording below, then approve immediately or save as a draft."
              : "Prepare the notice wording and dates below — Counsel will review and approve it before service."
        }
        size="lg"
        footer={
          createdRenewalResult ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <a
                href={`/api/notices/${createdRenewalResult.id}/pdf`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-ledger)] px-3.5 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
              >
                <FilePdf size={14} weight="regular" />
                Download PDF
              </a>
              {whatsappContext ? (
                <WhatsAppShareButton
                  phone={whatsappContext.tenantPhone}
                  label="Send WhatsApp reminder"
                  text={buildRenewalWhatsAppText({
                    chamberName: whatsappContext.chamberName,
                    tenantName: whatsappContext.tenantName,
                    unitLabel: whatsappContext.unitLabel,
                    propertyTitle: whatsappContext.propertyTitle,
                    expiresDate: createdRenewalResult.expiresDate,
                    agreedRentFormatted: whatsappContext.agreedRentFormatted,
                  })}
                />
              ) : null}
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setDraftOpen(false);
                  setCreatedRenewalResult(null);
                }}
              >
                Done
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isPending}
                onClick={() => setDraftOpen(false)}
              >
                Cancel
              </Button>
              {draftType === "RENEWAL_DEMAND" ? (
                <Button
                  type="button"
                  size="sm"
                  loading={isPending}
                  onClick={() => submitDraft(false)}
                >
                  Save renewal reminder
                </Button>
              ) : canVerify ? (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={isPending}
                    onClick={() => submitDraft(false)}
                  >
                    Save as draft
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    loading={isPending}
                    onClick={() => submitDraft(true)}
                  >
                    <SealCheck size={14} weight="fill" />
                    Approve &amp; save notice
                  </Button>
                </>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  loading={isPending}
                  onClick={() => submitDraft(false)}
                >
                  Save draft for Counsel review
                </Button>
              )}
            </div>
          )
        }
      >
        {createdRenewalResult ? (
          <div className="rounded-xl border border-[var(--status-active-border)] bg-[var(--status-active-bg)] px-4 py-4 text-sm text-[var(--status-active-fg)]">
            <p className="font-semibold">
              Formal rent renewal reminder created for {noticeContext.tenantName}
              .
            </p>
            <p className="mt-1 text-xs opacity-90">
              It has been added to the tenancy notice history and is ready to
              download or send via WhatsApp.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {error ? (
              <div className="flex items-start gap-2 rounded-lg border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--status-overdue-fg)]">
                <WarningCircle
                  size={15}
                  weight="fill"
                  className="mt-0.5 shrink-0"
                />
                <span>{error}</span>
              </div>
            ) : null}

            <div className="grid gap-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <FieldLabel htmlFor="draft-notice-type">Notice type</FieldLabel>
                <Select
                  id="draft-notice-type"
                  value={draftType}
                  disabled={isPending}
                  onChange={(e) => {
                    const nextType = e.target
                      .value as SerializedNotice["noticeType"];
                    setDraftType(nextType);
                    setDraftExpiresDate(defaultExpiryForType(nextType));
                  }}
                >
                  <option value="RENEWAL_DEMAND">Rent renewal reminder</option>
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
                <FieldLabel htmlFor="draft-issued-date">Issue date</FieldLabel>
                <Input
                  id="draft-issued-date"
                  type="date"
                  disabled={isPending}
                  value={draftIssuedDate}
                  onChange={(e) => setDraftIssuedDate(e.target.value)}
                  className="tabular-nums"
                />
              </div>

              <div>
                <FieldLabel
                  htmlFor="draft-expires-date"
                  hint={
                    calculation.recommendedExpiryDate &&
                    draftType !== "SEVEN_DAY_INTENTION"
                      ? `Statutory guide: ${formatDisplayDate(calculation.recommendedExpiryDate)}`
                      : "Calculated automatically if left blank"
                  }
                >
                  Proposed expiry date
                </FieldLabel>
                <Input
                  id="draft-expires-date"
                  type="date"
                  disabled={isPending}
                  value={draftExpiresDate}
                  onChange={(e) => setDraftExpiresDate(e.target.value)}
                  className="tabular-nums"
                />
              </div>

              <div className="sm:col-span-2">
                <FieldLabel htmlFor="draft-ref">
                  Landlord instruction reference (optional)
                </FieldLabel>
                <Input
                  id="draft-ref"
                  disabled={isPending}
                  value={draftRef}
                  onChange={(e) => setDraftRef(e.target.value)}
                  placeholder="e.g., Client instruction letter of 14 Jan 2026"
                />
              </div>
            </div>

            {/* Live Letterhead Preview & Editable Body */}
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-4">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
                <div className="text-xs text-[var(--ink-secondary)]">
                  <p className="font-semibold text-[var(--ink-primary)]">
                    TO: {noticeContext.tenantName}
                  </p>
                  <p>
                    {noticeContext.unitLabel}, {noticeContext.propertyTitle}
                  </p>
                  <p className="mt-1 font-semibold tracking-wide text-[var(--accent-chambers)]">
                    {getNoticeHeading(draftType)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => {
                    setDraftBodyTouched(false);
                    setDraftBody(
                      computeTemplateBody(draftType, draftExpiresDate),
                    );
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--surface-ledger)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-secondary)] transition-colors hover:text-[var(--ink-primary)]"
                >
                  <ArrowCounterClockwise size={12} weight="bold" />
                  Reset to standard wording
                </button>
              </div>

              <div className="mt-3">
                <FieldLabel
                  htmlFor="draft-custom-body"
                  hint="This exact wording is printed on the letterhead PDF. Separate paragraphs with a blank line."
                >
                  Notice wording
                </FieldLabel>
                <Textarea
                  id="draft-custom-body"
                  rows={8}
                  disabled={isPending}
                  value={draftBody}
                  onChange={(e) => {
                    setDraftBodyTouched(true);
                    setDraftBody(e.target.value);
                  }}
                  className="font-serif text-[13px] leading-relaxed"
                />
              </div>
            </div>

            <div>
              <FieldLabel
                htmlFor="draft-notes"
                hint="Internal only — never printed on the tenant PDF"
              >
                Internal chamber notes (optional)
              </FieldLabel>
              <Input
                id="draft-notes"
                disabled={isPending}
                value={draftNotes}
                onChange={(e) => setDraftNotes(e.target.value)}
                placeholder="e.g., Special lease clause 4(b), arrears breakdown, or service instructions"
              />
            </div>
          </div>
        )}
      </ResponsiveSheet>

      {/* 2. Review & Edit Notice Sheet */}
      <ResponsiveSheet
        open={Boolean(reviewingNotice)}
        onClose={() => {
          if (!isPending) setReviewingNoticeId(null);
        }}
        title={
          reviewingNotice
            ? isReviewEditable
              ? reviewRequiresApproval && !reviewIsApproved && canVerify
                ? "Review & approve notice"
                : "Edit notice draft"
              : NOTICE_TYPE_LABELS[reviewingNotice.noticeType]
            : "Notice"
        }
        description={
          reviewingNotice
            ? isReviewEditable
              ? "Read the full letter below. You can adjust the dates or wording before saving."
              : "This notice is locked to preserve the exact legal record."
            : undefined
        }
        size="lg"
        footer={
          reviewingNotice ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <a
                href={`/api/notices/${reviewingNotice.id}/pdf`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-ledger)] px-3 text-xs font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
              >
                <FilePdf size={14} weight="regular" />
                Download PDF
              </a>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isPending}
                  onClick={() => setReviewingNoticeId(null)}
                >
                  {isReviewEditable ? "Cancel" : "Close"}
                </Button>
                {isReviewEditable ? (
                  canVerify && reviewRequiresApproval && !reviewIsApproved ? (
                    <>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={isPending}
                        onClick={() => submitEdit(false)}
                      >
                        Save draft only
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        loading={isPending}
                        onClick={() => submitEdit(true)}
                      >
                        <SealCheck size={14} weight="fill" />
                        Approve &amp; save
                      </Button>
                    </>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      loading={isPending}
                      onClick={() => submitEdit(false)}
                    >
                      Save changes
                    </Button>
                  )
                ) : null}
              </div>
            </div>
          ) : null
        }
      >
        {reviewingNotice ? (
          <div className="space-y-4">
            {editError ? (
              <div className="flex items-start gap-2 rounded-lg border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--status-overdue-fg)]">
                <WarningCircle
                  size={15}
                  weight="fill"
                  className="mt-0.5 shrink-0"
                />
                <span>{editError}</span>
              </div>
            ) : null}

            {/* Submitter & Approval Metadata Strip */}
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3.5 py-2.5 text-xs text-[var(--ink-secondary)]">
              <Badge tone={statusTone(reviewingNotice.status)} dot>
                {formatNoticeStatus(reviewingNotice.status)}
              </Badge>
              {reviewRequiresApproval ? (
                reviewIsApproved ? (
                  <Badge tone="brass">
                    <SealCheck size={12} weight="fill" />
                    Approved
                    {reviewingNotice.verifiedByName
                      ? ` by ${reviewingNotice.verifiedByName}`
                      : ""}
                  </Badge>
                ) : (
                  <Badge tone="watch">Needs Counsel approval</Badge>
                )
              ) : null}
              {reviewingNotice.draftedByName ? (
                <span>
                  Drafted by{" "}
                  <strong className="font-medium text-[var(--ink-primary)]">
                    {reviewingNotice.draftedByName}
                  </strong>
                </span>
              ) : null}
            </div>

            {isReviewEditable && !canVerify && reviewIsApproved ? (
              <div className="rounded-lg border border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)] px-3.5 py-2.5 text-xs text-[var(--ink-primary)]">
                Note: This draft was previously approved by Counsel. Saving
                edits without Counsel approval permission will mark it as
                needing fresh Counsel approval before service.
              </div>
            ) : null}

            {isReviewEditable ? (
              <>
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div>
                    <FieldLabel htmlFor="edit-issued-date">
                      Issue date
                    </FieldLabel>
                    <Input
                      id="edit-issued-date"
                      type="date"
                      disabled={isPending}
                      value={editIssuedDate}
                      onChange={(e) => setEditIssuedDate(e.target.value)}
                      className="tabular-nums"
                    />
                  </div>
                  <div>
                    <FieldLabel
                      htmlFor="edit-expires-date"
                      hint={
                        calculation.recommendedExpiryDate &&
                        reviewingNotice.noticeType !== "SEVEN_DAY_INTENTION"
                          ? `Statutory guide: ${formatDisplayDate(calculation.recommendedExpiryDate)}`
                          : undefined
                      }
                    >
                      Expiry date
                    </FieldLabel>
                    <Input
                      id="edit-expires-date"
                      type="date"
                      disabled={isPending}
                      value={editExpiresDate}
                      onChange={(e) => setEditExpiresDate(e.target.value)}
                      className="tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <FieldLabel htmlFor="edit-ref">
                      Landlord instruction reference
                    </FieldLabel>
                    <Input
                      id="edit-ref"
                      disabled={isPending}
                      value={editRef}
                      onChange={(e) => setEditRef(e.target.value)}
                      placeholder="e.g., Client instruction letter of 14 Jan 2026"
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
                    <div className="text-xs text-[var(--ink-secondary)]">
                      <p className="font-semibold text-[var(--ink-primary)]">
                        TO: {noticeContext.tenantName}
                      </p>
                      <p>
                        {noticeContext.unitLabel}, {noticeContext.propertyTitle}
                      </p>
                      <p className="mt-1 font-semibold tracking-wide text-[var(--accent-chambers)]">
                        {getNoticeHeading(reviewingNotice.noticeType)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() =>
                        setEditBody(
                          computeTemplateBody(
                            reviewingNotice.noticeType,
                            editExpiresDate,
                          ),
                        )
                      }
                      className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--surface-ledger)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-secondary)] transition-colors hover:text-[var(--ink-primary)]"
                    >
                      <ArrowCounterClockwise size={12} weight="bold" />
                      Reset to standard wording
                    </button>
                  </div>

                  <div className="mt-3">
                    <FieldLabel
                      htmlFor="edit-custom-body"
                      hint="Printed verbatim on the formal PDF. Separate paragraphs with a blank line."
                    >
                      Notice wording
                    </FieldLabel>
                    <Textarea
                      id="edit-custom-body"
                      rows={9}
                      disabled={isPending}
                      value={editBody}
                      onChange={(e) => setEditBody(e.target.value)}
                      className="font-serif text-[13px] leading-relaxed"
                    />
                  </div>
                </div>

                <div>
                  <FieldLabel
                    htmlFor="edit-notes"
                    hint="Internal only — never printed on the tenant PDF"
                  >
                    Internal chamber notes (optional)
                  </FieldLabel>
                  <Input
                    id="edit-notes"
                    disabled={isPending}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Internal review comments or service instructions"
                  />
                </div>
              </>
            ) : (
              /* Read-only Letter Preview for Served / Expired / Withdrawn Notices */
              <div className="space-y-4 rounded-xl border border-[var(--border-hairline)] bg-white p-5 text-[13px] leading-relaxed text-[var(--ink-primary)]">
                <div className="flex flex-wrap justify-between gap-2 border-b border-[var(--border-hairline)] pb-3 text-xs text-[var(--ink-secondary)]">
                  <span>
                    Ref:{" "}
                    {reviewingNotice.landlordInstructionRef ||
                      `NTC-${reviewingNotice.id.slice(0, 8).toUpperCase()}`}
                  </span>
                  <span className="tabular-nums">
                    Dated:{" "}
                    {formatDisplayDate(
                      reviewingNotice.issuedDate ||
                        reviewingNotice.createdAt.slice(0, 10),
                    )}
                  </span>
                </div>
                <div className="text-xs">
                  <p className="font-semibold">TO: {noticeContext.tenantName}</p>
                  <p className="text-[var(--ink-secondary)]">
                    {noticeContext.unitLabel}, {noticeContext.propertyTitle},{" "}
                    {noticeContext.propertyAddress}
                  </p>
                </div>
                <p className="text-center text-xs font-bold tracking-wide text-[var(--accent-chambers)] underline">
                  {getNoticeHeading(reviewingNotice.noticeType)}
                </p>
                <div className="space-y-3 font-serif text-[13px] leading-relaxed">
                  {splitNoticeBodyParagraphs(editBody).map((para, idx) => (
                    <p key={idx}>{para}</p>
                  ))}
                </div>
                {reviewingNotice.servedDate ? (
                  <div className="border-t border-[var(--border-hairline)] pt-3 text-xs text-[var(--ink-secondary)]">
                    Served on{" "}
                    <strong className="text-[var(--ink-primary)]">
                      {formatDisplayDate(reviewingNotice.servedDate)}
                    </strong>
                    {reviewingNotice.serviceMethod
                      ? ` via ${formatServiceMethod(reviewingNotice.serviceMethod).toLowerCase()}`
                      : ""}
                    {reviewingNotice.servedByName
                      ? ` by ${reviewingNotice.servedByName}`
                      : ""}
                    .
                  </div>
                ) : null}
              </div>
            )}
          </div>
        ) : null}
      </ResponsiveSheet>

      {/* 3. Log Service Sheet */}
      <ResponsiveSheet
        open={Boolean(servingNotice)}
        onClose={() => {
          if (!isPending) setServingNoticeId(null);
        }}
        title="Log notice service"
        description={
          servingNotice
            ? `Record how and when ${NOTICE_TYPE_LABELS[servingNotice.noticeType]} was delivered to ${noticeContext.tenantName}.`
            : undefined
        }
        size="md"
        footer={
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
            <Button
              type="submit"
              form="log-notice-service-form"
              size="sm"
              loading={isPending}
            >
              {isPending ? "Saving..." : "Confirm service"}
            </Button>
          </div>
        }
      >
        {servingNotice ? (
          <form
            id="log-notice-service-form"
            onSubmit={handleServe}
            className="space-y-4"
          >
            {serveError ? (
              <div className="flex items-start gap-2 rounded-lg border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--status-overdue-fg)]">
                <WarningCircle
                  size={15}
                  weight="fill"
                  className="mt-0.5 shrink-0"
                />
                <span>{serveError}</span>
              </div>
            ) : null}
            <fieldset
              disabled={isPending}
              className={`grid gap-3.5 transition-opacity sm:grid-cols-2 ${isPending ? "opacity-75" : ""}`}
            >
              <input type="hidden" name="noticeId" value={servingNotice.id} />
              <input type="hidden" name="tenancyId" value={tenancyId} />
              <div>
                <FieldLabel htmlFor="serve-date" required>
                  Date served
                </FieldLabel>
                <Input
                  id="serve-date"
                  name="servedDate"
                  type="date"
                  required
                  defaultValue={todayIso}
                  className="tabular-nums"
                />
              </div>
              <div>
                <FieldLabel htmlFor="serve-expires" required>
                  Expiry date
                </FieldLabel>
                <Input
                  id="serve-expires"
                  name="expiresDate"
                  type="date"
                  required
                  defaultValue={
                    servingNotice.expiresDate ||
                    calculation.recommendedExpiryDate ||
                    todayIso
                  }
                  className="tabular-nums"
                />
              </div>
              <div>
                <FieldLabel htmlFor="serve-method" required>
                  Service method
                </FieldLabel>
                <Select
                  id="serve-method"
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
                <FieldLabel htmlFor="serve-by" required>
                  Served by
                </FieldLabel>
                <Input
                  id="serve-by"
                  name="servedByName"
                  required
                  defaultValue={defaultServerName}
                />
              </div>
            </fieldset>
          </form>
        ) : null}
      </ResponsiveSheet>

      {/* 4. Context-Aware Cancel Draft / Withdraw Notice Dialog */}
      <ConfirmDialog
        open={Boolean(waivingNotice)}
        onClose={() => {
          if (!isPending) {
            setWaivingNoticeId(null);
            setWaiveReason("");
          }
        }}
        title={
          waivingNotice?.status === "DRAFT"
            ? "Cancel this draft notice?"
            : "Withdraw (waive) this served notice?"
        }
        description={
          waivingNotice?.status === "DRAFT"
            ? "Cancelling withdraws this unserved draft and records your reason on the chamber audit log."
            : "Withdrawing waives this notice, returns the tenancy to Active status, and records the landlord's instructions permanently on the audit log."
        }
        confirmLabel={
          waivingNotice?.status === "DRAFT" ? "Cancel draft" : "Withdraw notice"
        }
        variant="danger"
        loading={isPending}
        confirmDisabled={waiveReason.trim().length < 5}
        onConfirm={handleWaive}
      >
        <FieldLabel
          htmlFor="waive-notice-reason"
          required
          hint="Minimum 5 characters — logged permanently for chamber records"
        >
          {waivingNotice?.status === "DRAFT"
            ? "Reason for cancelling draft"
            : "Reason for withdrawing notice"}
        </FieldLabel>
        <Input
          id="waive-notice-reason"
          value={waiveReason}
          onChange={(e) => setWaiveReason(e.target.value)}
          placeholder={
            waivingNotice?.status === "DRAFT"
              ? "e.g., Drafted in error or tenant renewed before service"
              : "e.g., Tenant settled arrears and landlord instructed renewal"
          }
        />
      </ConfirmDialog>
    </section>
  );
}
