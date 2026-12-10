import "dotenv/config";
import { renderToBuffer } from "@react-pdf/renderer";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDirectClient } from "@/db/direct";
import {
  chamberMemberships,
  chambers,
  clients,
  properties,
  statutoryNotices,
  tenancies,
  units,
  users,
} from "@/db/schema";
import { addDays, todayIsoUtc } from "@/lib/dates";
import type { EmailMessage } from "@/lib/email";
import { ForbiddenError } from "@/lib/rbac";
import {
  draftNotice,
  markNoticeServed,
  updateNoticeDraft,
  verifyNoticeByCounsel,
} from "@/modules/notices/service";
import {
  runDailyExpirySweep,
  runDatabaseHeartbeat,
} from "@/modules/notifications/sweep";
import { assignTenancy } from "@/modules/tenancies/service";
import { StatutoryNoticeDocument } from "@/pdf/statutory-notice";

const TEST_ADMIN_URL =
  process.env.DATABASE_TEST_URL ||
  "postgresql://postgres:deedly_test_pw@localhost:5433/deedly_test";
const TEST_APP_URL =
  "postgresql://deedly_app:deedly_app_test_pw@localhost:5433/deedly_test";

describe("Sprint 3 statutory notices, PDF generation & daily sweep (deedly_app RLS)", () => {
  const admin = createDirectClient(TEST_ADMIN_URL);
  const app = createDirectClient(TEST_APP_URL);

  let principalUserId: string;
  let principalEmail: string;
  let associateUserId: string;
  let associateEmail: string;
  let clerkUserId: string;
  let chamberId: string;
  let unitId: string;
  let tenancyId: string;
  let stage1NoticeId: string;

  async function withTestChamber<T>(
    cid: string,
    fn: (tx: Parameters<Parameters<typeof app.db.transaction>[0]>[0]) => Promise<T>,
  ): Promise<T> {
    return app.db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT set_config('app.current_chamber_id', ${cid}, true)`,
      );
      return fn(tx);
    });
  }

  beforeAll(async () => {
    const suffix = crypto.randomUUID().slice(0, 8);
    principalEmail = `principal-s3-${suffix}@deedly.local`;
    const [principal] = await admin.db
      .insert(users)
      .values({
        fullName: "Ngozi Okafor SAN",
        email: principalEmail,
      })
      .returning();
    principalUserId = principal.id;

    associateEmail = `associate-s3-${suffix}@deedly.local`;
    const [associate] = await admin.db
      .insert(users)
      .values({
        fullName: "Chuka Senior Associate",
        email: associateEmail,
      })
      .returning();
    associateUserId = associate.id;

    const [clerk] = await admin.db
      .insert(users)
      .values({
        fullName: "Musa Litigation Clerk",
        email: `clerk-s3-${suffix}@deedly.local`,
      })
      .returning();
    clerkUserId = clerk.id;

    const [chamber] = await admin.db
      .insert(chambers)
      .values({
        name: `Okafor & Partners ${suffix}`,
        slug: `okafor-partners-${suffix}`,
        email: `chambers-s3-${suffix}@deedly.local`,
      })
      .returning();
    chamberId = chamber.id;

    await admin.db.insert(chamberMemberships).values([
      { chamberId, userId: principalUserId, role: "PRINCIPAL", isActive: true },
      { chamberId, userId: associateUserId, role: "ASSOCIATE", isActive: true },
      { chamberId, userId: clerkUserId, role: "CLERK", isActive: true },
    ]);

    await withTestChamber(chamberId, async (tx) => {
      const [client] = await tx
        .insert(clients)
        .values({
          chamberId,
          clientType: "INDIVIDUAL",
          fullName: "Alhaji Danjuma",
          phone: "+2348030001111",
        })
        .returning();

      const [prop] = await tx
        .insert(properties)
        .values({
          chamberId,
          clientId: client.id,
          title: "Danjuma Heights",
          propertyType: "BLOCK_OF_FLATS",
          addressLine: "8 Aminu Kano Crescent, Wuse II",
          city: "Abuja",
          state: "FCT - Abuja",
        })
        .returning();

      const [unit] = await tx
        .insert(units)
        .values({
          chamberId,
          propertyId: prop.id,
          unitLabel: "Flat 3B",
          unitCategory: "RESIDENTIAL",
          currency: "NGN",
          targetAnnualRentMinor: 350_000_000n,
        })
        .returning();
      unitId = unit.id;

      // Cycle ending in 20 days -> triggers DUE_1_30 in daily sweep
      const today = todayIsoUtc();
      const cycleStart = addDays(today, -345);
      const cycleEnd = addDays(today, 20);

      const created = await assignTenancy(tx, {
        chamberId,
        actorUserId: principalUserId,
        unitId,
        newTenant: {
          fullName: "Emeka Nwosu",
          phone: "+2348091112222",
        },
        tenancyType: "YEARLY",
        jurisdictionState: "FCT - Abuja",
        agreedRentMinor: 350_000_000n,
        currency: "NGN",
        startDate: cycleStart,
        customEndDate: cycleEnd,
      });
      tenancyId = created.tenancyId;
    });
  });

  afterAll(async () => {
    await app.client.end();
    await admin.client.end();
  });

  it("enforces Counsel verification before serving Stage 1 Notice to Quit", async () => {
    const draft = await withTestChamber(chamberId, (tx) =>
      draftNotice(tx, {
        chamberId,
        actorUserId: clerkUserId,
        role: "CLERK",
        tenancyId,
        noticeType: "NOTICE_TO_QUIT",
        landlordInstructionRef: "Letter dated 10 Jan 2026",
        expiresDate: addDays(todayIsoUtc(), -5), // past date so we can test Stage 2 afterward
      }),
    );
    stage1NoticeId = draft.id;
    expect(draft.status).toBe("DRAFT");

    // Clerk cannot verify
    await expect(
      withTestChamber(chamberId, (tx) =>
        verifyNoticeByCounsel(tx, {
          chamberId,
          actorUserId: clerkUserId,
          role: "CLERK",
          noticeId: stage1NoticeId,
        }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);

    // Cannot serve before Counsel verification
    await expect(
      withTestChamber(chamberId, (tx) =>
        markNoticeServed(tx, {
          chamberId,
          actorUserId: clerkUserId,
          role: "CLERK",
          noticeId: stage1NoticeId,
          servedDate: addDays(todayIsoUtc(), -200),
          expiresDate: addDays(todayIsoUtc(), -5),
          serviceMethod: "PERSONAL",
          servedByName: "Musa Litigation Clerk",
        }),
      ),
    ).rejects.toThrow("require counsel verification");

    // Principal verifies -> Clerk can now log service
    const verified = await withTestChamber(chamberId, (tx) =>
      verifyNoticeByCounsel(tx, {
        chamberId,
        actorUserId: principalUserId,
        role: "PRINCIPAL",
        noticeId: stage1NoticeId,
      }),
    );
    expect(verified.counselVerifiedBy).toBe(principalUserId);

    // Stage 2 blocked before Stage 1 is actually served
    await expect(
      withTestChamber(chamberId, (tx) =>
        draftNotice(tx, {
          chamberId,
          actorUserId: principalUserId,
          role: "PRINCIPAL",
          tenancyId,
          noticeType: "SEVEN_DAY_INTENTION",
        }),
      ),
    ).rejects.toThrow("Stage 2 blocked");

    const served = await withTestChamber(chamberId, (tx) =>
      markNoticeServed(tx, {
        chamberId,
        actorUserId: clerkUserId,
        role: "CLERK",
        noticeId: stage1NoticeId,
        servedDate: addDays(todayIsoUtc(), -200),
        expiresDate: addDays(todayIsoUtc(), -5),
        serviceMethod: "PERSONAL",
        servedByName: "Musa Litigation Clerk",
      }),
    );
    expect(served.status).toBe("SERVED");

    const [t] = await withTestChamber(chamberId, (tx) =>
      tx.select().from(tenancies).where(eq(tenancies.id, tenancyId)),
    );
    expect(t.status).toBe("NOTICE_SERVED");
  });

  it("allows Stage 2 Seven-Day Intention after Stage 1 has expired and renders valid PDF", async () => {
    const stage2 = await withTestChamber(chamberId, (tx) =>
      draftNotice(tx, {
        chamberId,
        actorUserId: principalUserId,
        role: "PRINCIPAL",
        tenancyId,
        noticeType: "SEVEN_DAY_INTENTION",
      }),
    );
    expect(stage2.noticeType).toBe("SEVEN_DAY_INTENTION");
    expect(stage2.status).toBe("DRAFT");

    const [n] = await withTestChamber(chamberId, (tx) =>
      tx
        .select()
        .from(statutoryNotices)
        .where(eq(statutoryNotices.id, stage1NoticeId)),
    );

    const pdfBuf = await renderToBuffer(
      StatutoryNoticeDocument({
        chamber: {
          name: "Okafor & Partners",
          address: "Abuja, FCT",
          email: "counsel@okafor.ng",
          phone: "+2348000000000",
        },
        noticeId: n.id,
        noticeType: "NOTICE_TO_QUIT",
        issuedDate: todayIsoUtc(),
        expiresDate: n.expiresDate ?? todayIsoUtc(),
        landlordName: "Alhaji Danjuma",
        tenantName: "Emeka Nwosu",
        propertyTitle: "Danjuma Heights",
        propertyAddress: "8 Aminu Kano Crescent, Wuse II, Abuja",
        unitLabel: "Flat 3B",
        jurisdictionState: "FCT - Abuja",
        tenancyType: "YEARLY",
        agreedRentFormatted: "₦3,500,000.00",
        counselVerified: true,
        verifiedByName: "Ngozi Okafor SAN",
        landlordInstructionRef: n.landlordInstructionRef,
      }),
    );
    expect(pdfBuf.subarray(0, 5).toString("utf8")).toBe("%PDF-");
  });

  it("emails Principals only, skips [Sample] tenancies, deduplicates milestones 1x, and runs DB heartbeat", async () => {
    const heartbeat = await runDatabaseHeartbeat(app.db);
    expect(heartbeat.ok).toBe(true);
    expect(heartbeat.dbTime.length).toBeGreaterThan(0);

    // Seed a [Sample] property & expiring tenancy in the same chamber — sweep must skip it
    await withTestChamber(chamberId, async (tx) => {
      const [sampleClient] = await tx
        .insert(clients)
        .values({
          chamberId,
          clientType: "INDIVIDUAL",
          fullName: "[Sample] Demo Landlord",
          phone: "+2348039990000",
        })
        .returning();
      const [sampleProp] = await tx
        .insert(properties)
        .values({
          chamberId,
          clientId: sampleClient.id,
          title: "[Sample] Demo Terrace",
          propertyType: "BLOCK_OF_FLATS",
          addressLine: "1 Demo Street",
          city: "Lagos",
          state: "Lagos",
        })
        .returning();
      const [sampleUnit] = await tx
        .insert(units)
        .values({
          chamberId,
          propertyId: sampleProp.id,
          unitLabel: "Unit 1",
          unitCategory: "RESIDENTIAL",
          currency: "NGN",
          targetAnnualRentMinor: 100_000_00n,
        })
        .returning();
      await assignTenancy(tx, {
        chamberId,
        actorUserId: principalUserId,
        unitId: sampleUnit.id,
        newTenant: {
          fullName: "[Sample] Demo Tenant",
          phone: "+2348099990000",
        },
        tenancyType: "YEARLY",
        jurisdictionState: "Lagos",
        startDate: addDays(todayIsoUtc(), -350),
        customEndDate: addDays(todayIsoUtc(), 15),
        agreedRentMinor: 100_000_00n,
        currency: "NGN",
      });
    });

    const sentEmails: EmailMessage[] = [];
    const mockSend = async (msg: EmailMessage) => {
      sentEmails.push(msg);
      return { sent: true, id: `mock-${sentEmails.length}` };
    };

    const run1 = await runDailyExpirySweep({
      chamberId,
      sendEmail: mockSend,
      dbClient: app.db,
      withChamber: withTestChamber,
    });
    expect(run1.chambersProcessed).toBe(1);
    expect(run1.alertsSent).toBe(1);
    expect(run1.alertsDeduplicated).toBe(0);
    expect(sentEmails).toHaveLength(1);
    // Strictly Principals only — Associate and Clerk must NOT receive daily alerts
    expect(sentEmails[0].to).toEqual([principalEmail]);
    expect(sentEmails[0].to).not.toContain(associateEmail);
    expect(sentEmails[0].html).not.toContain("[Sample]");

    // Second run on same milestone/cycle must be deduplicated cleanly
    const run2 = await runDailyExpirySweep({
      chamberId,
      sendEmail: mockSend,
      dbClient: app.db,
      withChamber: withTestChamber,
    });
    expect(run2.alertsSent).toBe(0);
    expect(run2.alertsDeduplicated).toBe(1);
    expect(sentEmails).toHaveLength(1);
  });

  it("supports 1-step Counsel approval, editable notice wording, non-Counsel re-approval reset, and locks served notices", async () => {
    // 1. Clerk cannot self-approve a statutory notice
    await expect(
      withTestChamber(chamberId, (tx) =>
        draftNotice(tx, {
          chamberId,
          actorUserId: clerkUserId,
          role: "CLERK",
          tenancyId,
          noticeType: "NOTICE_TO_QUIT",
          approveImmediately: true,
        }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);

    // 2. Principal can draft + edit wording + approve in 1 step
    const oneStep = await withTestChamber(chamberId, (tx) =>
      draftNotice(tx, {
        chamberId,
        actorUserId: principalUserId,
        role: "PRINCIPAL",
        tenancyId,
        noticeType: "NOTICE_TO_QUIT",
        customBody:
          "WE, Okafor & Partners, pursuant to Clause 4(b), give you formal Notice to Quit.",
        approveImmediately: true,
      }),
    );
    expect(oneStep.draftedBy).toBe(principalUserId);
    expect(oneStep.counselVerifiedBy).toBe(principalUserId);
    expect(oneStep.counselVerifiedAt).not.toBeNull();
    expect(oneStep.customBody).toContain("Clause 4(b)");

    // 3. Non-Counsel editing an approved draft clears verification so Counsel must re-approve
    const editedByClerk = await withTestChamber(chamberId, (tx) =>
      updateNoticeDraft(tx, {
        chamberId,
        actorUserId: clerkUserId,
        role: "CLERK",
        noticeId: oneStep.id,
        customBody: "Clerk typo fix — needs fresh Counsel sign-off.",
      }),
    );
    expect(editedByClerk.counselVerifiedAt).toBeNull();
    expect(editedByClerk.counselVerifiedBy).toBeNull();
    expect(editedByClerk.customBody).toBe(
      "Clerk typo fix — needs fresh Counsel sign-off.",
    );

    // 4. Counsel reviews, edits wording + date, and approves atomically
    const approvedByCounsel = await withTestChamber(chamberId, (tx) =>
      updateNoticeDraft(tx, {
        chamberId,
        actorUserId: principalUserId,
        role: "PRINCIPAL",
        noticeId: oneStep.id,
        customBody: "Final Counsel-approved wording for formal service.",
        approveNow: true,
      }),
    );
    expect(approvedByCounsel.counselVerifiedBy).toBe(principalUserId);
    expect(approvedByCounsel.counselVerifiedAt).not.toBeNull();
    expect(approvedByCounsel.customBody).toBe(
      "Final Counsel-approved wording for formal service.",
    );

    // 5. Once SERVED, editing is blocked to preserve the legal record
    await expect(
      withTestChamber(chamberId, (tx) =>
        updateNoticeDraft(tx, {
          chamberId,
          actorUserId: principalUserId,
          role: "PRINCIPAL",
          noticeId: stage1NoticeId,
          customBody: "Attempted post-service tamper",
        }),
      ),
    ).rejects.toThrow(/cannot be edited/i);
  });
});
