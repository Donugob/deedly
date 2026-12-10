import { and, desc, eq } from "drizzle-orm";
import type { ChamberTx } from "@/db";
import { auditLogs, statutoryNotices, tenancies } from "@/db/schema";
import { todayIsoUtc, type NoticePeriodUnit, type TenancyType } from "@/lib/dates";
import {
  assertPermission,
  ForbiddenError,
  hasPermission,
  type ChamberRole,
  type ChamberRolePermissions,
} from "@/lib/rbac";
import {
  calculateNoticeToQuitWindow,
  calculateSevenDayIntention,
} from "@/lib/statutory-notices";
import { openNextRentCycle } from "@/modules/tenancies/service";

export type NoticeType =
  | "RENEWAL_DEMAND"
  | "NOTICE_TO_QUIT"
  | "SEVEN_DAY_INTENTION";

export type ServiceMethod =
  | "PERSONAL"
  | "SUBSTITUTED_PASTED"
  | "COURIER"
  | "EMAIL_WHATSAPP"
  | "OTHER";

export interface DraftNoticeInput {
  chamberId: string;
  actorUserId: string;
  role: ChamberRole;
  rolePermissions?: ChamberRolePermissions | null;
  tenancyId: string;
  noticeType: NoticeType;
  landlordInstructionRef?: string | null;
  issuedDate?: string | null;
  expiresDate?: string | null;
  customBody?: string | null;
  notes?: string | null;
  approveImmediately?: boolean;
  asOfDate?: string;
}

export async function draftNotice(tx: ChamberTx, input: DraftNoticeInput) {
  assertPermission(input.role, "notice:draft", input.rolePermissions);
  if (input.approveImmediately) {
    assertPermission(input.role, "notice:verify", input.rolePermissions);
  }

  const [tenancy] = await tx
    .select()
    .from(tenancies)
    .where(
      and(
        eq(tenancies.id, input.tenancyId),
        eq(tenancies.chamberId, input.chamberId),
      ),
    )
    .limit(1);

  if (!tenancy) {
    throw new Error("Tenancy not found in this chamber.");
  }

  const asOf = input.asOfDate ?? todayIsoUtc();
  let computedExpiry = input.expiresDate || null;

  if (input.noticeType === "NOTICE_TO_QUIT") {
    if (!tenancy.requiresNoticeToQuit) {
      throw new Error(
        "This fixed-term tenancy expires by effluxion of time and does not require a Notice to Quit. Draft a Seven-Day Notice of Owner's Intention instead.",
      );
    }
    const calc = calculateNoticeToQuitWindow({
      tenancyType: tenancy.tenancyType as TenancyType,
      jurisdictionState: tenancy.jurisdictionState,
      currentCycleStart: tenancy.currentCycleStart,
      currentCycleEnd: tenancy.currentCycleEnd,
      requiresNoticeToQuit: tenancy.requiresNoticeToQuit,
      noticePeriodValue: tenancy.noticePeriodValue,
      noticePeriodUnit: tenancy.noticePeriodUnit as NoticePeriodUnit | null,
      anniversaryRuleApplies: tenancy.anniversaryRuleApplies,
      asOfDate: asOf,
    });
    computedExpiry = computedExpiry || calc.recommendedExpiryDate;
  } else if (input.noticeType === "SEVEN_DAY_INTENTION") {
    if (tenancy.requiresNoticeToQuit) {
      // Must have a SERVED or EXPIRED Notice to Quit whose expiry date has elapsed
      const priorNtqs = await tx
        .select()
        .from(statutoryNotices)
        .where(
          and(
            eq(statutoryNotices.chamberId, input.chamberId),
            eq(statutoryNotices.tenancyId, tenancy.id),
            eq(statutoryNotices.noticeType, "NOTICE_TO_QUIT"),
          ),
        )
        .orderBy(desc(statutoryNotices.createdAt));

      const validNtq = priorNtqs.find(
        (n) =>
          (n.status === "EXPIRED" || n.status === "SERVED") &&
          n.expiresDate &&
          n.expiresDate < asOf,
      );

      if (!validNtq || !validNtq.expiresDate) {
        throw new Error(
          "Stage 2 blocked: A Seven-Day Notice of Owner's Intention can only be drafted after a served Notice to Quit has expired without waiver.",
        );
      }

      const sevenDay = calculateSevenDayIntention(validNtq.expiresDate, asOf);
      computedExpiry = computedExpiry || sevenDay.recommendedExpiryDate;
    } else {
      // Fixed-term tenancy must have passed expiration
      if (tenancy.currentCycleEnd >= asOf) {
        throw new Error(
          `Stage 2 blocked: Fixed-term lease has not yet expired (expires ${tenancy.currentCycleEnd}).`,
        );
      }
      const sevenDay = calculateSevenDayIntention(tenancy.currentCycleEnd, asOf);
      computedExpiry = computedExpiry || sevenDay.recommendedExpiryDate;
    }
  } else if (input.noticeType === "RENEWAL_DEMAND") {
    computedExpiry = computedExpiry || tenancy.currentCycleEnd;
  }

  const shouldApproveNow =
    Boolean(input.approveImmediately) && input.noticeType !== "RENEWAL_DEMAND";
  const now = new Date();

  const [created] = await tx
    .insert(statutoryNotices)
    .values({
      chamberId: input.chamberId,
      tenancyId: tenancy.id,
      noticeType: input.noticeType,
      status: "DRAFT",
      landlordInstructionRef: input.landlordInstructionRef?.trim() || null,
      issuedDate: input.issuedDate || asOf,
      expiresDate: computedExpiry,
      draftedBy: input.actorUserId,
      customBody: input.customBody?.trim() || null,
      counselVerifiedBy: shouldApproveNow ? input.actorUserId : null,
      counselVerifiedAt: shouldApproveNow ? now : null,
      notes: input.notes?.trim() || null,
    })
    .returning();

  await tx.insert(auditLogs).values({
    chamberId: input.chamberId,
    actorUserId: input.actorUserId,
    action: "STATUTORY_NOTICE_DRAFTED",
    targetTable: "statutory_notices",
    targetId: created.id,
    metadata: {
      tenancyId: tenancy.id,
      noticeType: input.noticeType,
      expiresDate: computedExpiry,
      approvedImmediately: shouldApproveNow,
      hasCustomBody: Boolean(created.customBody),
    },
  });

  if (shouldApproveNow) {
    await tx.insert(auditLogs).values({
      chamberId: input.chamberId,
      actorUserId: input.actorUserId,
      action: "STATUTORY_NOTICE_VERIFIED",
      targetTable: "statutory_notices",
      targetId: created.id,
      metadata: {
        noticeType: input.noticeType,
        expiresDate: computedExpiry,
        approvedOnDraft: true,
      },
    });
  }

  return created;
}

export interface UpdateNoticeDraftInput {
  chamberId: string;
  actorUserId: string;
  role: ChamberRole;
  rolePermissions?: ChamberRolePermissions | null;
  noticeId: string;
  issuedDate?: string | null;
  expiresDate?: string | null;
  landlordInstructionRef?: string | null;
  customBody?: string | null;
  notes?: string | null;
  approveNow?: boolean;
}

export async function updateNoticeDraft(
  tx: ChamberTx,
  input: UpdateNoticeDraftInput,
) {
  const canVerify = hasPermission(
    input.role,
    "notice:verify",
    input.rolePermissions,
  );
  const canDraft = hasPermission(
    input.role,
    "notice:draft",
    input.rolePermissions,
  );

  if (input.approveNow) {
    assertPermission(input.role, "notice:verify", input.rolePermissions);
  } else if (!canDraft && !canVerify) {
    assertPermission(input.role, "notice:draft", input.rolePermissions);
  }

  const [notice] = await tx
    .select()
    .from(statutoryNotices)
    .where(
      and(
        eq(statutoryNotices.id, input.noticeId),
        eq(statutoryNotices.chamberId, input.chamberId),
      ),
    )
    .limit(1);

  if (!notice) {
    throw new Error("Notice not found.");
  }
  if (notice.status !== "DRAFT") {
    throw new Error(
      "Served, expired, or withdrawn notices cannot be edited to preserve the legal record.",
    );
  }

  const now = new Date();
  let counselVerifiedBy = notice.counselVerifiedBy;
  let counselVerifiedAt = notice.counselVerifiedAt;
  const approvingStatutory =
    Boolean(input.approveNow) && notice.noticeType !== "RENEWAL_DEMAND";

  if (approvingStatutory) {
    counselVerifiedBy = input.actorUserId;
    counselVerifiedAt = now;
  } else if (notice.counselVerifiedAt) {
    if (canVerify) {
      counselVerifiedBy = input.actorUserId;
      counselVerifiedAt = now;
    } else {
      // Non-Counsel edited a previously approved draft — require fresh Counsel approval
      counselVerifiedBy = null;
      counselVerifiedAt = null;
    }
  }

  const nextIssuedDate =
    input.issuedDate !== undefined
      ? input.issuedDate || notice.issuedDate
      : notice.issuedDate;
  const nextExpiresDate =
    input.expiresDate !== undefined
      ? input.expiresDate || notice.expiresDate
      : notice.expiresDate;
  const nextRef =
    input.landlordInstructionRef !== undefined
      ? input.landlordInstructionRef?.trim() || null
      : notice.landlordInstructionRef;
  const nextCustomBody =
    input.customBody !== undefined
      ? input.customBody?.trim() || null
      : notice.customBody;
  const nextNotes =
    input.notes !== undefined ? input.notes?.trim() || null : notice.notes;

  const [updated] = await tx
    .update(statutoryNotices)
    .set({
      issuedDate: nextIssuedDate,
      expiresDate: nextExpiresDate,
      landlordInstructionRef: nextRef,
      customBody: nextCustomBody,
      notes: nextNotes,
      counselVerifiedBy,
      counselVerifiedAt,
      updatedAt: now,
    })
    .where(
      and(
        eq(statutoryNotices.id, notice.id),
        eq(statutoryNotices.chamberId, input.chamberId),
      ),
    )
    .returning();

  await tx.insert(auditLogs).values({
    chamberId: input.chamberId,
    actorUserId: input.actorUserId,
    action: "STATUTORY_NOTICE_UPDATED",
    targetTable: "statutory_notices",
    targetId: notice.id,
    metadata: {
      noticeType: notice.noticeType,
      expiresDate: updated.expiresDate,
      hasCustomBody: Boolean(updated.customBody),
      approvedNow: approvingStatutory,
    },
  });

  if (approvingStatutory) {
    await tx.insert(auditLogs).values({
      chamberId: input.chamberId,
      actorUserId: input.actorUserId,
      action: "STATUTORY_NOTICE_VERIFIED",
      targetTable: "statutory_notices",
      targetId: notice.id,
      metadata: {
        noticeType: notice.noticeType,
        expiresDate: updated.expiresDate,
      },
    });
  }

  return updated;
}

export async function verifyNoticeByCounsel(
  tx: ChamberTx,
  input: {
    chamberId: string;
    actorUserId: string;
    role: ChamberRole;
    rolePermissions?: ChamberRolePermissions | null;
    noticeId: string;
    expiresDate?: string | null;
  },
) {
  assertPermission(input.role, "notice:verify", input.rolePermissions);

  const [notice] = await tx
    .select()
    .from(statutoryNotices)
    .where(
      and(
        eq(statutoryNotices.id, input.noticeId),
        eq(statutoryNotices.chamberId, input.chamberId),
      ),
    )
    .limit(1);

  if (!notice) {
    throw new Error("Notice not found.");
  }
  if (notice.status !== "DRAFT") {
    throw new Error("Only DRAFT notices can be verified by counsel.");
  }

  const [updated] = await tx
    .update(statutoryNotices)
    .set({
      expiresDate: input.expiresDate || notice.expiresDate,
      counselVerifiedBy: input.actorUserId,
      counselVerifiedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(statutoryNotices.id, notice.id),
        eq(statutoryNotices.chamberId, input.chamberId),
      ),
    )
    .returning();

  await tx.insert(auditLogs).values({
    chamberId: input.chamberId,
    actorUserId: input.actorUserId,
    action: "STATUTORY_NOTICE_VERIFIED",
    targetTable: "statutory_notices",
    targetId: notice.id,
    metadata: {
      noticeType: notice.noticeType,
      expiresDate: updated.expiresDate,
    },
  });

  return updated;
}

export async function markNoticeServed(
  tx: ChamberTx,
  input: {
    chamberId: string;
    actorUserId: string;
    role: ChamberRole;
    rolePermissions?: ChamberRolePermissions | null;
    noticeId: string;
    servedDate: string;
    expiresDate: string;
    serviceMethod: ServiceMethod;
    servedByName: string;
  },
) {
  assertPermission(input.role, "notice:serve", input.rolePermissions);

  const [notice] = await tx
    .select()
    .from(statutoryNotices)
    .where(
      and(
        eq(statutoryNotices.id, input.noticeId),
        eq(statutoryNotices.chamberId, input.chamberId),
      ),
    )
    .limit(1);

  if (!notice) {
    throw new Error("Notice not found.");
  }
  if (notice.status !== "DRAFT") {
    throw new Error("Only DRAFT notices can be marked as served.");
  }
  if (
    (notice.noticeType === "NOTICE_TO_QUIT" ||
      notice.noticeType === "SEVEN_DAY_INTENTION") &&
    !notice.counselVerifiedAt
  ) {
    throw new Error(
      "Statutory notices require counsel verification before they can be marked served.",
    );
  }
  if (
    (notice.noticeType === "NOTICE_TO_QUIT" ||
      notice.noticeType === "SEVEN_DAY_INTENTION") &&
    notice.counselVerifiedAt &&
    notice.expiresDate &&
    input.expiresDate !== notice.expiresDate &&
    !hasPermission(input.role, "notice:verify", input.rolePermissions)
  ) {
    throw new ForbiddenError(
      "Only Counsel with notice approval permission can alter the expiry date of a verified statutory notice.",
    );
  }
  if (input.expiresDate < input.servedDate) {
    throw new Error("Notice expiry date cannot precede the service date.");
  }

  const [updated] = await tx
    .update(statutoryNotices)
    .set({
      status: "SERVED",
      servedDate: input.servedDate,
      expiresDate: input.expiresDate,
      serviceMethod: input.serviceMethod,
      servedByName: input.servedByName.trim(),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(statutoryNotices.id, notice.id),
        eq(statutoryNotices.chamberId, input.chamberId),
      ),
    )
    .returning();

  if (
    notice.noticeType === "NOTICE_TO_QUIT" ||
    notice.noticeType === "SEVEN_DAY_INTENTION"
  ) {
    await tx
      .update(tenancies)
      .set({ status: "NOTICE_SERVED", updatedAt: new Date() })
      .where(
        and(
          eq(tenancies.id, notice.tenancyId),
          eq(tenancies.chamberId, input.chamberId),
        ),
      );
  }

  await tx.insert(auditLogs).values({
    chamberId: input.chamberId,
    actorUserId: input.actorUserId,
    action: "STATUTORY_NOTICE_SERVED",
    targetTable: "statutory_notices",
    targetId: notice.id,
    metadata: {
      noticeType: notice.noticeType,
      servedDate: input.servedDate,
      expiresDate: input.expiresDate,
      serviceMethod: input.serviceMethod,
    },
  });

  return updated;
}

export async function waiveNotice(
  tx: ChamberTx,
  input: {
    chamberId: string;
    actorUserId: string;
    role: ChamberRole;
    rolePermissions?: ChamberRolePermissions | null;
    noticeId: string;
    waivedReason: string;
    restoreTenancyActive?: boolean;
  },
) {
  const reason = input.waivedReason.trim();
  if (reason.length < 5) {
    throw new Error("A written reason of at least 5 characters is required.");
  }

  const [notice] = await tx
    .select()
    .from(statutoryNotices)
    .where(
      and(
        eq(statutoryNotices.id, input.noticeId),
        eq(statutoryNotices.chamberId, input.chamberId),
      ),
    )
    .limit(1);

  if (!notice) {
    throw new Error("Notice not found.");
  }

  const canVerify = hasPermission(
    input.role,
    "notice:verify",
    input.rolePermissions,
  );
  const canDraft = hasPermission(
    input.role,
    "notice:draft",
    input.rolePermissions,
  );
  if (notice.status === "DRAFT") {
    if (!canDraft && !canVerify) {
      assertPermission(input.role, "notice:draft", input.rolePermissions);
    }
  } else {
    assertPermission(input.role, "notice:verify", input.rolePermissions);
  }

  const [updated] = await tx
    .update(statutoryNotices)
    .set({
      status: "WAIVED",
      waivedReason: reason,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(statutoryNotices.id, notice.id),
        eq(statutoryNotices.chamberId, input.chamberId),
      ),
    )
    .returning();

  if (input.restoreTenancyActive && notice.status !== "DRAFT") {
    const [restoredTenancy] = await tx
      .update(tenancies)
      .set({ status: "ACTIVE", updatedAt: new Date() })
      .where(
        and(
          eq(tenancies.id, notice.tenancyId),
          eq(tenancies.chamberId, input.chamberId),
        ),
      )
      .returning({
        id: tenancies.id,
        tenancyType: tenancies.tenancyType,
      });

    // If rent for the current cycle was already paid in full while the notice was active,
    // automatically open the next cycle for periodic tenancies so renewal is never stranded.
    if (restoredTenancy && restoredTenancy.tenancyType !== "FIXED_TERM") {
      await openNextRentCycle(tx, {
        chamberId: input.chamberId,
        actorUserId: input.actorUserId,
        tenancyId: restoredTenancy.id,
        reason: "Auto-opened after statutory notice waiver",
        idempotentIfOpen: true,
      });
    }
  }

  await tx.insert(auditLogs).values({
    chamberId: input.chamberId,
    actorUserId: input.actorUserId,
    action: "STATUTORY_NOTICE_WAIVED",
    targetTable: "statutory_notices",
    targetId: notice.id,
    metadata: { reason, restoreTenancyActive: Boolean(input.restoreTenancyActive) },
  });

  return updated;
}
