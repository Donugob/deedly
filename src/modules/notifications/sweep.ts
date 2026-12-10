import { createHash } from "node:crypto";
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
import {
  resolveAppUrl,
  SendByteApiError,
  sendEmail as defaultSendEmail,
  type EmailSender,
} from "@/lib/email";
import { renderDailyExpiryAlertEmail } from "@/lib/email-templates";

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

/**
 * Classifies a tenancy's remaining days into a deduplicated statutory/renewal milestone key.
 * Keys include `currentCycleEnd` so each lease cycle triggers at most one alert per milestone.
 */
export function resolveExpiryMilestone(
  daysRemaining: number,
  currentCycleEnd: string,
  requiresNoticeToQuit: boolean,
): { key: string; label: string } | null {
  if (daysRemaining < 0) {
    return {
      key: `EXPIRY_OVERDUE_${currentCycleEnd}`,
      label: `Expired (${Math.abs(daysRemaining)}d overdue)`,
    };
  }
  if (daysRemaining <= 30) {
    return {
      key: `EXPIRY_30D_${currentCycleEnd}`,
      label:
        daysRemaining === 0
          ? "Expires today"
          : `30-day expiry alert (${daysRemaining}d left)`,
    };
  }
  if (daysRemaining <= 90) {
    return {
      key: `EXPIRY_90D_${currentCycleEnd}`,
      label: `90-day renewal window (${daysRemaining}d left)`,
    };
  }
  if (requiresNoticeToQuit && daysRemaining >= 175 && daysRemaining <= 195) {
    return {
      key: `NOTICE_6M_HORIZON_${currentCycleEnd}`,
      label: `6-month notice window (${daysRemaining}d left)`,
    };
  }
  return null;
}

/**
 * Lightweight PostgreSQL heartbeat used by the daily GitHub Actions job so
 * free-tier Supabase projects register live activity every 24 hours and never
 * auto-pause from 7-day inactivity.
 */
export async function runDatabaseHeartbeat(
  dbClient: AppDb = defaultDb,
): Promise<{ ok: true; dbTime: string }> {
  const rows = await dbClient.execute<{ now: string }>(
    sql`SELECT NOW()::text AS now`,
  );
  return {
    ok: true,
    dbTime: rows[0]?.now ?? new Date().toISOString(),
  };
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

    // Daily deadline alerts go strictly to active Chamber Principals
    const recipients = await db
      .select({ email: users.email, fullName: users.fullName })
      .from(chamberMemberships)
      .innerJoin(users, eq(users.id, chamberMemberships.userId))
      .where(
        and(
          eq(chamberMemberships.chamberId, chamber.id),
          eq(chamberMemberships.isActive, true),
          eq(users.isActive, true),
          eq(chamberMemberships.role, "PRINCIPAL"),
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
          JOIN tenants tn ON tn.id = t.tenant_id AND tn.chamber_id = u.chamber_id
          JOIN units un ON un.id = t.unit_id AND un.chamber_id = u.chamber_id
          JOIN properties p ON p.id = un.property_id AND p.chamber_id = u.chamber_id
          WHERE u.chamber_id = ${chamber.id}::uuid
            AND u.days_until_expiry <= 195
            AND p.title NOT LIKE '[Sample]%'
            AND tn.full_name NOT LIKE '[Sample]%'
            AND NOT EXISTS (
              SELECT 1
              FROM audit_logs a
              WHERE a.chamber_id = u.chamber_id
                AND a.action = 'SAMPLE_PORTFOLIO_LOADED'
                AND a.target_table = 'clients'
                AND a.target_id = p.client_id
            )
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

    const idempotencyKey = `daily-sweep-${createHash("sha256")
      .update(`${chamber.id}:${[...claimedLogIds].sort().join(",")}`)
      .digest("hex")
      .slice(0, 32)}`;

    try {
      await emailSender({
        to: recipientEmails,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        idempotencyKey,
        tags: ["daily-alert"],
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
      console.error(
        `[Deedly] Daily expiry sweep email failed for chamber ${chamber.id}:`,
        msg,
      );
      const isQuotaOrRateLimit =
        (err instanceof SendByteApiError &&
          (err.status === 429 ||
            err.status === 402 ||
            err.code === "rate_limit_exceeded" ||
            err.code === "quota_exceeded" ||
            err.code === "payment_required")) ||
        /quota|rate[_ ]limit|payment_required|429|402|daily limit/i.test(msg);
      if (isQuotaOrRateLimit) {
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
