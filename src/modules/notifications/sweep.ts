import { and, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import {
  db as defaultDb,
  withChamberContext as defaultWithChamberContext,
  type AppDb,
  type ChamberTx,
} from "@/db";
import {
  chamberMemberships,
  chambers,
  notificationLogs,
  rateLimit,
  sessions,
  users,
  verifications,
} from "@/db/schema";
import { todayIsoUtc } from "@/lib/dates";
import {
  resolveAppUrl,
  sendEmail as defaultSendEmail,
  type EmailSender,
} from "@/lib/email";
import {
  renderDailyExpiryAlertEmail,
  renderWeeklyDigestEmail,
} from "@/lib/email-templates";
import { formatMinorUnits } from "@/lib/money";

export interface SweepAlertItem {
  tenancyId: string;
  tenantName: string;
  unitLabel: string;
  propertyTitle: string;
  currentCycleEnd: string;
  daysRemaining: number;
  notificationKey: string;
  milestoneLabel: string;
}

export interface DailySweepSummary {
  chambersProcessed: number;
  alertsEvaluated: number;
  alertsSent: number;
  alertsDeduplicated: number;
}

export interface WeeklyDigestSummary {
  chambersProcessed: number;
  digestsSent: number;
  digestsDeduplicated: number;
}

/**
 * Classifies a tenancy's remaining days into a deduplicated statutory/renewal milestone key.
 * Keys include `currentCycleEnd` so each lease cycle gets one clean alert per milestone.
 */
export function resolveExpiryMilestone(
  daysRemaining: number,
  currentCycleEnd: string,
  requiresNoticeToQuit: boolean,
): { key: string; label: string } | null {
  if (daysRemaining < 0) {
    return {
      key: `EXPIRY_OVERDUE_${currentCycleEnd}`,
      label: `Expired (${Math.abs(daysRemaining)} days overdue)`,
    };
  }
  if (daysRemaining <= 30) {
    return {
      key: `EXPIRY_30D_${currentCycleEnd}`,
      label: `Due within 30 days (${daysRemaining}d left)`,
    };
  }
  if (daysRemaining <= 90) {
    return {
      key: `EXPIRY_90D_${currentCycleEnd}`,
      label: `Due within 90 days (${daysRemaining}d left)`,
    };
  }
  if (requiresNoticeToQuit && daysRemaining >= 175 && daysRemaining <= 195) {
    return {
      key: `NOTICE_6M_HORIZON_${currentCycleEnd}`,
      label: `6-Month Statutory Notice to Quit checkpoint (${daysRemaining}d left)`,
    };
  }
  return null;
}

function isoWeekKey(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(
    ((date.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7,
  );
  return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export async function runDailyExpirySweep(options?: {
  chamberId?: string;
  sendEmail?: EmailSender;
  dbClient?: AppDb;
  withChamber?: <T>(
    chamberId: string,
    fn: (tx: ChamberTx) => Promise<T>,
  ) => Promise<T>;
}): Promise<DailySweepSummary> {
  const emailSender = options?.sendEmail ?? defaultSendEmail;
  const db = options?.dbClient ?? defaultDb;
  const withChamberContext = options?.withChamber ?? defaultWithChamberContext;
  const targetChambers = options?.chamberId
    ? await db
        .select()
        .from(chambers)
        .where(
          and(
            eq(chambers.id, options.chamberId),
            isNull(chambers.archivedAt),
          ),
        )
    : await db
        .select()
        .from(chambers)
        .where(isNull(chambers.archivedAt));

  const summary: DailySweepSummary = {
    chambersProcessed: 0,
    alertsEvaluated: 0,
    alertsSent: 0,
    alertsDeduplicated: 0,
  };

  for (const chamber of targetChambers) {
    summary.chambersProcessed += 1;

    // Fetch Principal & Associate recipients for this chamber (global tables)
    const recipients = await db
      .select({ email: users.email, fullName: users.fullName })
      .from(chamberMemberships)
      .innerJoin(users, eq(users.id, chamberMemberships.userId))
      .where(
        and(
          eq(chamberMemberships.chamberId, chamber.id),
          eq(chamberMemberships.isActive, true),
          eq(users.isActive, true),
          sql`${chamberMemberships.role} IN ('PRINCIPAL', 'ASSOCIATE')`,
        ),
      );

    if (recipients.length === 0) {
      continue;
    }

    const recipientEmails = recipients.map((r) => r.email);
    const primaryRecipient = recipientEmails.join(", ").slice(0, 255);

    const { newAlerts, claimedLogIds } = await withChamberContext(
      chamber.id,
      async (tx) => {
        const rows = await tx.execute<{
          tenancy_id: string;
          days_until_expiry: number;
          current_cycle_end: string;
          requires_notice_to_quit: boolean;
          tenant_name: string;
          unit_label: string;
          property_title: string;
        }>(sql`
          SELECT
            u.tenancy_id,
            u.days_until_expiry,
            t.current_cycle_end::text,
            t.requires_notice_to_quit,
            tn.full_name AS tenant_name,
            un.unit_label,
            p.title AS property_title
          FROM v_tenancy_urgency u
          JOIN tenancies t ON t.id = u.tenancy_id AND t.chamber_id = u.chamber_id
          JOIN tenants tn ON tn.id = t.tenant_id AND tn.chamber_id = t.chamber_id
          JOIN units un ON un.id = t.unit_id AND un.chamber_id = t.chamber_id
          JOIN properties p ON p.id = un.property_id AND p.chamber_id = un.chamber_id
          WHERE u.chamber_id = ${chamber.id}::uuid
            AND u.days_until_expiry <= 195
          ORDER BY u.days_until_expiry ASC
        `);

        const candidates: Array<{
          alert: SweepAlertItem;
          logRow: {
            chamberId: string;
            tenancyId: string;
            notificationKey: string;
            channel: string;
            recipient: string;
            status: string;
          };
        }> = [];

        for (const row of rows) {
          const milestone = resolveExpiryMilestone(
            Number(row.days_until_expiry),
            row.current_cycle_end,
            row.requires_notice_to_quit,
          );
          if (!milestone) continue;

          summary.alertsEvaluated += 1;
          candidates.push({
            alert: {
              tenancyId: row.tenancy_id,
              tenantName: row.tenant_name,
              unitLabel: row.unit_label,
              propertyTitle: row.property_title,
              currentCycleEnd: row.current_cycle_end,
              daysRemaining: Number(row.days_until_expiry),
              notificationKey: milestone.key,
              milestoneLabel: milestone.label,
            },
            logRow: {
              chamberId: chamber.id,
              tenancyId: row.tenancy_id,
              notificationKey: milestone.key,
              channel: "EMAIL",
              recipient: primaryRecipient,
              status: "QUEUED",
            },
          });
        }

        if (candidates.length === 0) {
          return { newAlerts: [] as SweepAlertItem[], claimedLogIds: [] as string[] };
        }

        const inserted = await tx
          .insert(notificationLogs)
          .values(candidates.map((c) => c.logRow))
          .onConflictDoNothing()
          .returning({
            id: notificationLogs.id,
            tenancyId: notificationLogs.tenancyId,
            notificationKey: notificationLogs.notificationKey,
          });

        const claimedSet = new Set(
          inserted.map((r) => `${r.tenancyId}::${r.notificationKey}`),
        );
        summary.alertsDeduplicated += candidates.length - inserted.length;

        const newlyClaimed = candidates
          .filter((c) =>
            claimedSet.has(`${c.alert.tenancyId}::${c.alert.notificationKey}`),
          )
          .map((c) => c.alert);

        return {
          newAlerts: newlyClaimed,
          claimedLogIds: inserted.map((r) => r.id),
        };
      },
    );

    if (newAlerts.length === 0) {
      continue;
    }

    const appUrl = resolveAppUrl();
    const rendered = renderDailyExpiryAlertEmail({
      chamberName: chamber.name,
      alerts: newAlerts,
      appUrl,
    });

    try {
      await emailSender({
        to: recipientEmails,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
      });

      if (claimedLogIds.length > 0) {
        await withChamberContext(chamber.id, async (tx) => {
          await tx
            .update(notificationLogs)
            .set({ status: "SENT" })
            .where(
              and(
                eq(notificationLogs.chamberId, chamber.id),
                inArray(notificationLogs.id, claimedLogIds),
              ),
            );
        });
      }
      summary.alertsSent += newAlerts.length;
    } catch (err) {
      // Release QUEUED claims so the next sweep retries cleanly instead of dropping alerts
      if (claimedLogIds.length > 0) {
        await withChamberContext(chamber.id, async (tx) => {
          await tx
            .delete(notificationLogs)
            .where(
              and(
                eq(notificationLogs.chamberId, chamber.id),
                inArray(notificationLogs.id, claimedLogIds),
              ),
            );
        }).catch(() => {});
      }
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[Deedly] Daily expiry sweep email failed for chamber ${chamber.id}:`, msg);
      if (/quota|rate limit|429|daily limit/i.test(msg)) {
        break;
      }
    }
  }

  // Zero-cost housekeeping: prune stale rate_limit (>24h) & expired auth rows (>7d)
  if (!options?.chamberId) {
    try {
      const rateCutoffMs = Date.now() - 24 * 60 * 60 * 1000;
      const authCutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      await Promise.all([
        db.delete(rateLimit).where(lt(rateLimit.lastRequest, rateCutoffMs)),
        db.delete(verifications).where(lt(verifications.expiresAt, authCutoff)),
        db.delete(sessions).where(lt(sessions.expiresAt, authCutoff)),
      ]);
    } catch {
      // Non-critical housekeeping failure must never abort sweep summary
    }
  }

  return summary;
}

export async function runWeeklyDigest(options?: {
  chamberId?: string;
  asOfDate?: string;
  sendEmail?: EmailSender;
  dbClient?: AppDb;
  withChamber?: <T>(
    chamberId: string,
    fn: (tx: ChamberTx) => Promise<T>,
  ) => Promise<T>;
}): Promise<WeeklyDigestSummary> {
  const emailSender = options?.sendEmail ?? defaultSendEmail;
  const db = options?.dbClient ?? defaultDb;
  const withChamberContext = options?.withChamber ?? defaultWithChamberContext;
  const weekKey = `WEEKLY_DIGEST_${isoWeekKey(options?.asOfDate ?? todayIsoUtc())}`;

  const targetChambers = options?.chamberId
    ? await db
        .select()
        .from(chambers)
        .where(
          and(
            eq(chambers.id, options.chamberId),
            isNull(chambers.archivedAt),
          ),
        )
    : await db
        .select()
        .from(chambers)
        .where(isNull(chambers.archivedAt));

  const summary: WeeklyDigestSummary = {
    chambersProcessed: 0,
    digestsSent: 0,
    digestsDeduplicated: 0,
  };

  for (const chamber of targetChambers) {
    summary.chambersProcessed += 1;

    const recipients = await db
      .select({ email: users.email })
      .from(chamberMemberships)
      .innerJoin(users, eq(users.id, chamberMemberships.userId))
      .where(
        and(
          eq(chamberMemberships.chamberId, chamber.id),
          eq(chamberMemberships.isActive, true),
          eq(users.isActive, true),
          sql`${chamberMemberships.role} IN ('PRINCIPAL', 'ASSOCIATE', 'ACCOUNTANT')`,
        ),
      );

    if (recipients.length === 0) continue;
    const recipientEmails = recipients.map((r) => r.email);
    const primaryRecipient = recipientEmails.join(", ").slice(0, 255);

    const payload = await withChamberContext(chamber.id, async (tx) => {
      const claimed = await tx
        .insert(notificationLogs)
        .values({
          chamberId: chamber.id,
          tenancyId: null,
          notificationKey: weekKey,
          channel: "EMAIL",
          recipient: primaryRecipient,
          status: "QUEUED",
        })
        .onConflictDoNothing()
        .returning({ id: notificationLogs.id });

      if (claimed.length === 0) {
        return null;
      }

      const [urgencyRows, trustRows] = await Promise.all([
        tx.execute<{ urgency_bucket: string; total: string }>(sql`
          SELECT urgency_bucket, COUNT(*)::text AS total
          FROM v_tenancy_urgency
          WHERE chamber_id = ${chamber.id}::uuid
          GROUP BY urgency_bucket
        `),
        tx.execute<{ currency: string; total_minor: string }>(sql`
          SELECT currency, COALESCE(SUM(net_trust_balance_minor), 0)::text AS total_minor
          FROM v_client_trust_balances
          WHERE chamber_id = ${chamber.id}::uuid
          GROUP BY currency
        `),
      ]);

      return { claimedId: claimed[0].id, urgencyRows, trustRows };
    });

    if (!payload) {
      summary.digestsDeduplicated += 1;
      continue;
    }

    const counts = new Map(
      payload.urgencyRows.map((r) => [r.urgency_bucket, Number(r.total)]),
    );
    const overdue = counts.get("OVERDUE") ?? 0;
    const due30 = counts.get("DUE_1_30") ?? 0;
    const due90 = counts.get("DUE_31_90") ?? 0;
    const horizon6m = counts.get("NOTICE_HORIZON_3_6M") ?? 0;

    const trustSummary =
      payload.trustRows.length === 0
        ? formatMinorUnits(0n, chamber.defaultCurrency)
        : payload.trustRows
            .map((r) => formatMinorUnits(r.total_minor, r.currency))
            .join(" · ");

    const appUrl = resolveAppUrl();
    const rendered = renderWeeklyDigestEmail({
      chamberName: chamber.name,
      overdue,
      due30,
      due90,
      horizon6m,
      trustSummary,
      dashboardUrl: `${appUrl}/dashboard`,
    });

    try {
      await emailSender({
        to: recipientEmails,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
      });

      await withChamberContext(chamber.id, async (tx) => {
        await tx
          .update(notificationLogs)
          .set({ status: "SENT" })
          .where(
            and(
              eq(notificationLogs.chamberId, chamber.id),
              eq(notificationLogs.id, payload.claimedId),
            ),
          );
      });
      summary.digestsSent += 1;
    } catch (err) {
      await withChamberContext(chamber.id, async (tx) => {
        await tx
          .delete(notificationLogs)
          .where(
            and(
              eq(notificationLogs.chamberId, chamber.id),
              eq(notificationLogs.id, payload.claimedId),
            ),
          );
      }).catch(() => {});
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[Deedly] Weekly digest email failed for chamber ${chamber.id}:`, msg);
      if (/quota|rate limit|429|daily limit/i.test(msg)) {
        break;
      }
    }
  }

  return summary;
}
