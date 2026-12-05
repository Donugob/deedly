import { and, eq, sql } from "drizzle-orm";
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
  users,
} from "@/db/schema";
import { todayIsoUtc } from "@/lib/dates";
import {
  escapeHtml,
  sendEmail as defaultSendEmail,
  type EmailSender,
} from "@/lib/email";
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
        .where(eq(chambers.id, options.chamberId))
    : await db.select().from(chambers);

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
          sql`${chamberMemberships.role} IN ('PRINCIPAL', 'ASSOCIATE')`,
        ),
      );

    if (recipients.length === 0) {
      continue;
    }

    const recipientEmails = recipients.map((r) => r.email);
    const primaryRecipient = recipientEmails.join(", ").slice(0, 255);

    const newAlerts = await withChamberContext(chamber.id, async (tx) => {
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

      const newlyClaimed: SweepAlertItem[] = [];

      for (const row of rows) {
        const milestone = resolveExpiryMilestone(
          Number(row.days_until_expiry),
          row.current_cycle_end,
          row.requires_notice_to_quit,
        );
        if (!milestone) continue;

        summary.alertsEvaluated += 1;

        const inserted = await tx
          .insert(notificationLogs)
          .values({
            chamberId: chamber.id,
            tenancyId: row.tenancy_id,
            notificationKey: milestone.key,
            channel: "EMAIL",
            recipient: primaryRecipient,
            status: "SENT",
          })
          .onConflictDoNothing()
          .returning({ id: notificationLogs.id });

        if (inserted.length === 0) {
          summary.alertsDeduplicated += 1;
          continue;
        }

        newlyClaimed.push({
          tenancyId: row.tenancy_id,
          tenantName: row.tenant_name,
          unitLabel: row.unit_label,
          propertyTitle: row.property_title,
          currentCycleEnd: row.current_cycle_end,
          daysRemaining: Number(row.days_until_expiry),
          notificationKey: milestone.key,
          milestoneLabel: milestone.label,
        });
      }

      return newlyClaimed;
    });

    if (newAlerts.length === 0) {
      continue;
    }

    const appUrl =
      process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
      "http://localhost:3000";

    const listHtml = newAlerts
      .map(
        (a) => `
          <tr>
            <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;font-weight:600;">${escapeHtml(a.tenantName)}</td>
            <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">${escapeHtml(a.unitLabel)}, ${escapeHtml(a.propertyTitle)}</td>
            <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;font-variant-numeric:tabular-nums;">${escapeHtml(a.currentCycleEnd)}</td>
            <td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">${escapeHtml(a.milestoneLabel)}</td>
          </tr>`,
      )
      .join("");

    const textLines = newAlerts.map(
      (a) =>
        `- ${a.tenantName} (${a.unitLabel}, ${a.propertyTitle}) | Ends ${a.currentCycleEnd} | ${a.milestoneLabel} | ${appUrl}/tenancies/${a.tenancyId}`,
    );

    await emailSender({
      to: recipientEmails,
      subject: `[Deedly] ${newAlerts.length} statutory & renewal alert(s) — ${chamber.name}`,
      html: `
        <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#0f172a;max-width:640px;">
          <h2 style="margin:0 0 8px;font-size:18px;color:#113a2f;">${escapeHtml(chamber.name)} — Daily Statutory Alert</h2>
          <p style="margin:0 0 16px;font-size:14px;color:#475569;">The following tenancies reached an expiration or statutory Notice to Quit milestone:</p>
          <table style="width:100%;border-collapse:collapse;font-size:13px;border:1px solid #e2e8f0;">
            <thead>
              <tr style="background:#f7f8fa;text-align:left;color:#475569;">
                <th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">Tenant</th>
                <th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">Premises</th>
                <th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">Cycle End</th>
                <th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">Milestone</th>
              </tr>
            </thead>
            <tbody>${listHtml}</tbody>
          </table>
          <p style="margin:16px 0 0;font-size:13px;">
            <a href="${escapeHtml(appUrl)}/notices" style="color:#113a2f;font-weight:600;">Open Statutory Notice Workbench</a>
          </p>
        </div>
      `,
      text: `${chamber.name} — Daily Statutory Alert\n\n${textLines.join("\n")}\n\nOpen workbench: ${appUrl}/notices`,
    });

    summary.alertsSent += newAlerts.length;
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
        .where(eq(chambers.id, options.chamberId))
    : await db.select().from(chambers);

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
          status: "SENT",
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

      return { urgencyRows, trustRows };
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

    const appUrl =
      process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
      "http://localhost:3000";

    await emailSender({
      to: recipientEmails,
      subject: `[Deedly] Monday Chambers Digest — ${chamber.name}`,
      html: `
        <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#0f172a;max-width:600px;">
          <h2 style="margin:0 0 8px;font-size:18px;color:#113a2f;">${escapeHtml(chamber.name)} — Monday Digest</h2>
          <p style="margin:0 0 16px;font-size:14px;color:#475569;">Weekly fiduciary and tenancy expiration summary:</p>
          <ul style="padding-left:18px;font-size:14px;line-height:1.7;">
            <li><strong>Overdue / Expired:</strong> ${overdue}</li>
            <li><strong>Expiring in 1–30 days:</strong> ${due30}</li>
            <li><strong>Expiring in 31–90 days:</strong> ${due90}</li>
            <li><strong>6-Month Notice to Quit Horizon:</strong> ${horizon6m}</li>
            <li><strong>Unremitted Client Trust Funds:</strong> ${escapeHtml(trustSummary)}</li>
          </ul>
          <p style="margin:16px 0 0;font-size:13px;">
            <a href="${escapeHtml(appUrl)}/dashboard" style="color:#113a2f;font-weight:600;">Open Deedly Command Center</a>
          </p>
        </div>
      `,
      text: `${chamber.name} — Monday Digest\n\nOverdue: ${overdue}\nDue 1–30d: ${due30}\nDue 31–90d: ${due90}\n6-Month Notice Horizon: ${horizon6m}\nUnremitted Client Trust Funds: ${trustSummary}\n\nCommand Center: ${appUrl}/dashboard`,
    });

    summary.digestsSent += 1;
  }

  return summary;
}
