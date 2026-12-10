import { formatDisplayDate } from "@/lib/dates";
import { escapeHtml } from "@/lib/email";
import { formatRole, ROLE_DESCRIPTIONS } from "@/lib/labels";
import type { ChamberRole } from "@/lib/rbac";

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

const FONT_SANS =
  "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif";
const FONT_SERIF = "Georgia,'Times New Roman',Times,serif";

function renderEmailLayout({
  preheader,
  chamberSubtitle,
  heading,
  bodyHtml,
  ctaLabel,
  ctaUrl,
  fallbackUrl,
  footerNote,
}: {
  preheader: string;
  chamberSubtitle?: string;
  heading: string;
  bodyHtml: string;
  ctaLabel?: string;
  ctaUrl?: string;
  fallbackUrl?: string;
  footerNote?: string;
}): string {
  const safePreheader = escapeHtml(preheader);
  const safeChamber = chamberSubtitle ? escapeHtml(chamberSubtitle) : "";
  const safeHeading = escapeHtml(heading);
  const safeCtaUrl = ctaUrl ? escapeHtml(ctaUrl) : "";
  const safeFallbackUrl = fallbackUrl ? escapeHtml(fallbackUrl) : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${safeHeading}</title>
</head>
<body style="margin:0;padding:0;background-color:#F5F6F3;font-family:${FONT_SANS};color:#0E1B17;-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${safePreheader}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F5F6F3;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:580px;background-color:#FFFFFF;border:1px solid #E1E6E3;border-radius:10px;overflow:hidden;">
          <!-- Sovereign Chambers Header Band -->
          <tr>
            <td style="background-color:#113A2F;padding:20px 28px;border-bottom:2px solid #C99A3B;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td>
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td valign="middle" style="padding-right:10px;">
                          <div style="width:18px;height:4px;background-color:#E2BC6B;border-radius:0 4px 0 0;margin-bottom:2px;font-size:0;line-height:0;">&nbsp;</div>
                          <div style="width:21px;height:4px;background-color:#FFFFFF;border-radius:0 2px 1px 0;margin-bottom:2px;font-size:0;line-height:0;">&nbsp;</div>
                          <div style="width:21px;height:4px;background-color:#FFFFFF;border-radius:0 1px 2px 0;margin-bottom:2px;font-size:0;line-height:0;">&nbsp;</div>
                          <div style="width:18px;height:4px;background-color:#FFFFFF;border-radius:0 0 4px 0;font-size:0;line-height:0;">&nbsp;</div>
                        </td>
                        <td valign="middle" style="font-family:${FONT_SERIF};font-size:21px;font-weight:700;letter-spacing:-0.01em;color:#FFFFFF;">
                          Deedly
                        </td>
                      </tr>
                    </table>
                  </td>
                  ${
                    safeChamber
                      ? `<td align="right" style="font-family:${FONT_SANS};font-size:12px;color:#C8DDD5;">${safeChamber}</td>`
                      : ""
                  }
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td style="padding:28px 28px 24px 28px;">
              <h1 style="margin:0 0 14px 0;font-family:${FONT_SERIF};font-size:22px;line-height:1.28;font-weight:600;color:#0E1B17;">
                ${safeHeading}
              </h1>
              <div style="font-family:${FONT_SANS};font-size:15px;line-height:1.6;color:#445751;">
                ${bodyHtml}
              </div>

              ${
                ctaLabel && safeCtaUrl
                  ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 0 0;">
                      <tr>
                        <td style="background-color:#113A2F;border-radius:8px;">
                          <a href="${safeCtaUrl}" style="display:inline-block;padding:12px 22px;font-family:${FONT_SANS};font-size:14px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:8px;">
                            ${escapeHtml(ctaLabel)}
                          </a>
                        </td>
                      </tr>
                    </table>`
                  : ""
              }

              ${
                safeFallbackUrl
                  ? `<div style="margin:20px 0 0 0;padding:12px 14px;background-color:#F5F6F3;border:1px solid #E1E6E3;border-radius:8px;">
                      <p style="margin:0 0 4px 0;font-size:12px;color:#667872;">
                        If the button does not open, copy and paste this link into your browser:
                      </p>
                      <p style="margin:0;font-size:12px;line-height:1.45;word-break:break-all;color:#113A2F;">
                        <a href="${safeFallbackUrl}" style="color:#113A2F;text-decoration:underline;">${safeFallbackUrl}</a>
                      </p>
                    </div>`
                  : ""
              }
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:16px 28px;background-color:#FAFBF9;border-top:1px solid #E1E6E3;font-family:${FONT_SANS};font-size:12px;line-height:1.5;color:#667872;">
              ${
                footerNote
                  ? `<p style="margin:0 0 6px 0;">${escapeHtml(footerNote)}</p>`
                  : ""
              }
              <p style="margin:0;">Deedly — Fiduciary Property &amp; Tenancy Workspace</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function renderTeamInviteEmail(input: {
  recipientName: string;
  chamberName: string;
  inviterName?: string | null;
  role: ChamberRole;
  inviteUrl: string;
  expiresHours?: number;
}): RenderedEmail {
  const roleLabel = formatRole(input.role);
  const roleDescription = ROLE_DESCRIPTIONS[input.role];
  const expiresHours = input.expiresHours ?? 72;
  const invitedBy = input.inviterName?.trim()
    ? `${escapeHtml(input.inviterName.trim())} has invited you`
    : "You have been invited";

  const bodyHtml = `
    <p style="margin:0 0 14px 0;">Hello ${escapeHtml(input.recipientName)},</p>
    <p style="margin:0 0 16px 0;">
      ${invitedBy} to join <strong style="color:#0E1B17;">${escapeHtml(input.chamberName)}</strong> on Deedly as <strong style="color:#113A2F;">${escapeHtml(roleLabel)}</strong>.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px 0;background-color:#F5F6F3;border:1px solid #E1E6E3;border-radius:8px;">
      <tr>
        <td style="padding:12px 14px;font-size:13px;line-height:1.5;color:#445751;">
          <strong style="color:#0E1B17;">Your access level (${escapeHtml(roleLabel)}):</strong> ${escapeHtml(roleDescription)}
        </td>
      </tr>
    </table>
    <p style="margin:0;">
      Click the button below to choose your password and open the workspace. This setup link expires in <strong>${expiresHours} hours</strong>.
    </p>
  `;

  return {
    subject: `You're invited to join ${input.chamberName} on Deedly`,
    html: renderEmailLayout({
      preheader: `Set your password to join ${input.chamberName} as ${roleLabel}.`,
      chamberSubtitle: input.chamberName,
      heading: `Join ${input.chamberName} on Deedly`,
      bodyHtml,
      ctaLabel: "Set password & join chamber",
      ctaUrl: input.inviteUrl,
      fallbackUrl: input.inviteUrl,
      footerNote: `If you were not expecting an invitation from ${input.chamberName}, you can safely ignore this email.`,
    }),
    text: [
      `Hello ${input.recipientName},`,
      ``,
      `${input.inviterName?.trim() ? `${input.inviterName.trim()} has invited you` : "You have been invited"} to join ${input.chamberName} on Deedly as ${roleLabel}.`,
      `Access level (${roleLabel}): ${roleDescription}`,
      ``,
      `Set your password and join here (link expires in ${expiresHours} hours):`,
      input.inviteUrl,
    ].join("\n"),
  };
}

export function renderTeamAddedExistingEmail(input: {
  recipientName: string;
  chamberName: string;
  inviterName?: string | null;
  role: ChamberRole;
  signInUrl: string;
}): RenderedEmail {
  const roleLabel = formatRole(input.role);
  const roleDescription = ROLE_DESCRIPTIONS[input.role];
  const addedBy = input.inviterName?.trim()
    ? `${escapeHtml(input.inviterName.trim())} has added you`
    : "You have been added";

  const bodyHtml = `
    <p style="margin:0 0 14px 0;">Hello ${escapeHtml(input.recipientName)},</p>
    <p style="margin:0 0 16px 0;">
      ${addedBy} to <strong style="color:#0E1B17;">${escapeHtml(input.chamberName)}</strong> on Deedly as <strong style="color:#113A2F;">${escapeHtml(roleLabel)}</strong>.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px 0;background-color:#F5F6F3;border:1px solid #E1E6E3;border-radius:8px;">
      <tr>
        <td style="padding:12px 14px;font-size:13px;line-height:1.5;color:#445751;">
          <strong style="color:#0E1B17;">Your access level (${escapeHtml(roleLabel)}):</strong> ${escapeHtml(roleDescription)}
        </td>
      </tr>
    </table>
    <p style="margin:0;">
      Sign in to Deedly to open this chamber workspace.
    </p>
  `;

  return {
    subject: `You've been added to ${input.chamberName} on Deedly`,
    html: renderEmailLayout({
      preheader: `You now have ${roleLabel} access to ${input.chamberName}.`,
      chamberSubtitle: input.chamberName,
      heading: `Added to ${input.chamberName}`,
      bodyHtml,
      ctaLabel: "Open chamber workspace",
      ctaUrl: input.signInUrl,
      fallbackUrl: input.signInUrl,
    }),
    text: [
      `Hello ${input.recipientName},`,
      ``,
      `You have been added to ${input.chamberName} on Deedly as ${roleLabel}.`,
      `Access level (${roleLabel}): ${roleDescription}`,
      ``,
      `Open this chamber workspace on Deedly:`,
      input.signInUrl,
    ].join("\n"),
  };
}

export function renderPasswordResetEmail(input: {
  recipientName: string;
  resetUrl: string;
  expiresMinutes?: number;
}): RenderedEmail {
  const expiresMinutes = input.expiresMinutes ?? 60;

  const bodyHtml = `
    <p style="margin:0 0 14px 0;">Hello ${escapeHtml(input.recipientName)},</p>
    <p style="margin:0 0 14px 0;">
      A password reset was requested for your Deedly profile. Use the button below to choose a new password.
    </p>
    <p style="margin:0;">
      This single-use link remains active for <strong>${expiresMinutes} minutes</strong>.
    </p>
  `;

  return {
    subject: "Deedly password reset link",
    html: renderEmailLayout({
      preheader: "Single-use link to choose a new password on Deedly.",
      heading: "Choose a new password",
      bodyHtml,
      ctaLabel: "Choose a new password",
      ctaUrl: input.resetUrl,
      fallbackUrl: input.resetUrl,
      footerNote:
        "If you did not request this, no changes have been made and you can safely ignore this email.",
    }),
    text: [
      `Hello ${input.recipientName},`,
      ``,
      `A password reset was requested for your Deedly profile.`,
      `Use this single-use link to choose a new password (active for ${expiresMinutes} minutes):`,
      input.resetUrl,
      ``,
      `If you did not request this, you can safely ignore this email.`,
    ].join("\n"),
  };
}

export function renderChamberWelcomeEmail(input: {
  principalName: string;
  chamberName: string;
  dashboardUrl: string;
}): RenderedEmail {
  const bodyHtml = `
    <p style="margin:0 0 14px 0;">Hello ${escapeHtml(input.principalName)},</p>
    <p style="margin:0 0 16px 0;">
      Your chamber workspace for <strong style="color:#0E1B17;">${escapeHtml(input.chamberName)}</strong> is ready on Deedly.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px 0;background-color:#F5F6F3;border:1px solid #E1E6E3;border-radius:8px;">
      <tr>
        <td style="padding:14px 16px;font-size:13px;line-height:1.65;color:#445751;">
          <p style="margin:0 0 6px 0;font-weight:600;color:#0E1B17;">Recommended first steps:</p>
          <p style="margin:0 0 4px 0;">1. Add your first landlord client and disbursement details.</p>
          <p style="margin:0 0 4px 0;">2. Register their property and rentable units (or load sample data to explore).</p>
          <p style="margin:0;">3. Assign tenants to start automatic rent and statutory notice tracking.</p>
        </td>
      </tr>
    </table>
    <p style="margin:0;">
      You can invite associates, litigation clerks, and accountants anytime under Settings &rarr; Team &amp; roles.
    </p>
  `;

  return {
    subject: `Your ${input.chamberName} workspace is ready on Deedly`,
    html: renderEmailLayout({
      preheader: `${input.chamberName} is now live on Deedly.`,
      chamberSubtitle: input.chamberName,
      heading: `Welcome to Deedly, ${input.principalName}`,
      bodyHtml,
      ctaLabel: "Open chamber workspace",
      ctaUrl: input.dashboardUrl,
      fallbackUrl: input.dashboardUrl,
    }),
    text: [
      `Hello ${input.principalName},`,
      ``,
      `Your chamber workspace for ${input.chamberName} is ready on Deedly.`,
      ``,
      `Recommended first steps:`,
      `1. Add your first landlord client and disbursement details.`,
      `2. Register their property and rentable units.`,
      `3. Assign tenants to start automatic rent and statutory notice tracking.`,
      ``,
      `Open your workspace: ${input.dashboardUrl}`,
    ].join("\n"),
  };
}

export interface DailyAlertEmailRow {
  tenancyId: string;
  tenantName: string;
  unitLabel: string;
  propertyTitle: string;
  currentCycleEnd: string;
  daysRemaining: number;
  milestoneLabel: string;
}

function urgencyBadgeStyle(daysRemaining: number): {
  bg: string;
  fg: string;
  border: string;
} {
  if (daysRemaining < 0) {
    return { bg: "#FDF2F2", fg: "#9B1C1C", border: "#F8B4B4" };
  }
  if (daysRemaining <= 30) {
    return { bg: "#FEF8EC", fg: "#8A4B08", border: "#F6D28B" };
  }
  if (daysRemaining <= 90) {
    return { bg: "#FCFBE8", fg: "#6D5B07", border: "#E8DF8E" };
  }
  return { bg: "#EEF5F8", fg: "#124E66", border: "#BDD7E3" };
}

export function renderDailyExpiryAlertEmail(input: {
  chamberName: string;
  alerts: DailyAlertEmailRow[];
  appUrl: string;
}): RenderedEmail {
  const baseUrl = input.appUrl.replace(/\/$/, "");
  const isSingle = input.alerts.length === 1;
  const firstAlert = input.alerts[0];
  const primaryCtaUrl =
    isSingle && firstAlert
      ? `${baseUrl}/tenancies/${firstAlert.tenancyId}`
      : `${baseUrl}/notices`;
  const primaryCtaLabel = isSingle
    ? "Open tenancy file"
    : "Review deadlines in Deedly";

  const rowsHtml = input.alerts
    .map((a) => {
      const badge = urgencyBadgeStyle(a.daysRemaining);
      const formattedEnd = formatDisplayDate(a.currentCycleEnd);
      const tenancyUrl = `${baseUrl}/tenancies/${a.tenancyId}`;
      return `
        <tr>
          <td style="padding:11px 12px;border-bottom:1px solid #E1E6E3;vertical-align:top;">
            <a href="${escapeHtml(tenancyUrl)}" style="font-weight:600;color:#113A2F;text-decoration:none;">${escapeHtml(a.tenantName)}</a>
            <div style="font-size:12px;color:#566862;margin-top:2px;">${escapeHtml(a.unitLabel)} &middot; ${escapeHtml(a.propertyTitle)}</div>
          </td>
          <td style="padding:11px 12px;border-bottom:1px solid #E1E6E3;vertical-align:top;white-space:nowrap;font-size:13px;color:#0E1B17;">
            ${escapeHtml(formattedEnd)}
          </td>
          <td style="padding:11px 12px;border-bottom:1px solid #E1E6E3;vertical-align:top;">
            <span style="display:inline-block;padding:3px 9px;border-radius:999px;font-size:11px;font-weight:600;background-color:${badge.bg};color:${badge.fg};border:1px solid ${badge.border};">
              ${escapeHtml(a.milestoneLabel)}
            </span>
          </td>
        </tr>`;
    })
    .join("");

  const introLine = isSingle
    ? `Good morning &mdash; the following tenancy in <strong style="color:#0E1B17;">${escapeHtml(input.chamberName)}</strong> has reached a key renewal or statutory notice milestone and needs your review:`
    : `Good morning &mdash; the following <strong style="color:#0E1B17;">${input.alerts.length} tenancies</strong> in <strong style="color:#0E1B17;">${escapeHtml(input.chamberName)}</strong> have reached key renewal or statutory notice milestones and need your review:`;

  const bodyHtml = `
    <p style="margin:0 0 16px 0;line-height:1.55;">
      ${introLine}
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;border:1px solid #E1E6E3;border-radius:8px;overflow:hidden;font-size:13px;">
      <thead>
        <tr style="background-color:#F5F6F3;text-align:left;color:#566862;font-size:12px;">
          <th style="padding:9px 12px;border-bottom:1px solid #E1E6E3;font-weight:600;">Tenant &amp; premises</th>
          <th style="padding:9px 12px;border-bottom:1px solid #E1E6E3;font-weight:600;">Rent cycle ends</th>
          <th style="padding:9px 12px;border-bottom:1px solid #E1E6E3;font-weight:600;">Milestone</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <p style="margin:16px 0 0 0;font-size:13px;line-height:1.55;color:#475852;">
      Select any tenant above to confirm landlord instructions, record a renewal, or draft a statutory notice. Each milestone is notified once per lease cycle&mdash;you will not receive duplicate reminders for the same milestone.
    </p>
  `;

  const subject =
    isSingle && firstAlert
      ? `[Deedly] Tenancy deadline alert: ${firstAlert.tenantName} — ${input.chamberName}`
      : `[Deedly] ${input.alerts.length} tenancy deadlines need attention — ${input.chamberName}`;

  const preheader =
    isSingle && firstAlert
      ? `${firstAlert.tenantName} (${firstAlert.unitLabel}, ${firstAlert.propertyTitle}) — ${firstAlert.milestoneLabel}.`
      : `${input.alerts.length} tenancies reached a renewal or statutory notice milestone in ${input.chamberName}.`;

  const textLines = input.alerts.map(
    (a) =>
      `- ${a.tenantName} (${a.unitLabel}, ${a.propertyTitle}) | Rent cycle ends ${formatDisplayDate(a.currentCycleEnd)} | ${a.milestoneLabel} | ${baseUrl}/tenancies/${a.tenancyId}`,
  );

  return {
    subject,
    html: renderEmailLayout({
      preheader,
      chamberSubtitle: input.chamberName,
      heading: isSingle ? "Tenancy deadline alert" : "Tenancy deadline alerts",
      bodyHtml,
      ctaLabel: primaryCtaLabel,
      ctaUrl: primaryCtaUrl,
      footerNote:
        "Automated chamber alert sent to Principals only. Each milestone is notified once per lease cycle.",
    }),
    text: [
      `${input.chamberName} — ${isSingle ? "Tenancy Deadline Alert" : "Tenancy Deadline Alerts"}`,
      "",
      ...textLines,
      "",
      "Select a tenancy link above to confirm landlord instructions, log a renewal, or draft a statutory notice. Each milestone is sent once per lease cycle.",
      "",
      `${primaryCtaLabel}: ${primaryCtaUrl}`,
    ].join("\n"),
  };
}

export function renderEmailVerificationEmail(input: {
  recipientName: string;
  verifyUrl: string;
}): RenderedEmail {
  const bodyHtml = `
    <p style="margin:0 0 14px 0;">Hello ${escapeHtml(input.recipientName)},</p>
    <p style="margin:0 0 14px 0;">
      Welcome to Deedly. Please confirm this email address so statutory notice reminders, receipts, and chamber updates reach you reliably.
    </p>
    <p style="margin:0;">
      Use the button below to finish setting up your workspace.
    </p>
  `;

  return {
    subject: "Confirm your email for Deedly",
    html: renderEmailLayout({
      preheader: "Confirm your email address to activate your Deedly workspace.",
      heading: "Confirm your email address",
      bodyHtml,
      ctaLabel: "Confirm email",
      ctaUrl: input.verifyUrl,
      fallbackUrl: input.verifyUrl,
      footerNote:
        "If you did not sign up for Deedly, you can safely ignore this message.",
    }),
    text: [
      `Hello ${input.recipientName},`,
      ``,
      `Welcome to Deedly. Please confirm your email address to activate your workspace:`,
      input.verifyUrl,
      ``,
      `If you did not sign up for Deedly, you can safely ignore this message.`,
    ].join("\n"),
  };
}

export function renderRentReceiptEmail(input: {
  chamberName: string;
  tenantName: string;
  receiptNumber: string;
  amountFormatted: string;
  propertyTitle: string;
  unitLabel: string;
  transactionDate: string;
  periodLabel?: string | null;
  paymentTitle?: string;
}): RenderedEmail {
  const title = input.paymentTitle || "Official Rent Receipt";
  const periodRow = input.periodLabel
    ? `<tr>
        <td style="padding:8px 12px;border-bottom:1px solid #E1E6E3;color:#667872;font-size:13px;">Period covered</td>
        <td style="padding:8px 12px;border-bottom:1px solid #E1E6E3;color:#0E1B17;font-size:13px;font-weight:600;text-align:right;">${escapeHtml(input.periodLabel)}</td>
      </tr>`
    : "";

  const bodyHtml = `
    <p style="margin:0 0 14px 0;">Dear ${escapeHtml(input.tenantName)},</p>
    <p style="margin:0 0 16px 0;">
      Please find attached your official receipt from <strong style="color:#0E1B17;">${escapeHtml(input.chamberName)}</strong> for your payment received on ${escapeHtml(formatDisplayDate(input.transactionDate))}.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px 0;background-color:#F5F6F3;border:1px solid #E1E6E3;border-radius:8px;border-collapse:collapse;">
      <tr>
        <td style="padding:8px 12px;border-bottom:1px solid #E1E6E3;color:#667872;font-size:13px;">Receipt number</td>
        <td style="padding:8px 12px;border-bottom:1px solid #E1E6E3;color:#0E1B17;font-size:13px;font-weight:600;text-align:right;">${escapeHtml(input.receiptNumber)}</td>
      </tr>
      <tr>
        <td style="padding:8px 12px;border-bottom:1px solid #E1E6E3;color:#667872;font-size:13px;">Premises</td>
        <td style="padding:8px 12px;border-bottom:1px solid #E1E6E3;color:#0E1B17;font-size:13px;font-weight:600;text-align:right;">${escapeHtml(input.unitLabel)}, ${escapeHtml(input.propertyTitle)}</td>
      </tr>
      ${periodRow}
      <tr>
        <td style="padding:10px 12px;color:#667872;font-size:13px;">Amount received</td>
        <td style="padding:10px 12px;color:#113A2F;font-family:${FONT_SERIF};font-size:18px;font-weight:600;text-align:right;">${escapeHtml(input.amountFormatted)}</td>
      </tr>
    </table>
    <p style="margin:0;font-size:13px;color:#445751;">
      The official PDF receipt is attached to this email for your records. Reply directly to this email if you have any questions.
    </p>
  `;

  return {
    subject: `${title} ${input.receiptNumber} — ${input.chamberName}`,
    html: renderEmailLayout({
      preheader: `${title} ${input.receiptNumber} for ${input.amountFormatted} from ${input.chamberName}.`,
      chamberSubtitle: input.chamberName,
      heading: `${title} (${input.receiptNumber})`,
      bodyHtml,
      footerNote: `Issued by ${input.chamberName} via Deedly.`,
    }),
    text: [
      `Dear ${input.tenantName},`,
      ``,
      `Please find attached your ${title} (${input.receiptNumber}) from ${input.chamberName}.`,
      `Premises: ${input.unitLabel}, ${input.propertyTitle}`,
      input.periodLabel ? `Period covered: ${input.periodLabel}` : null,
      `Date: ${formatDisplayDate(input.transactionDate)}`,
      `Amount received: ${input.amountFormatted}`,
      ``,
      `Reply to this email if you have any questions.`,
    ]
      .filter((line): line is string => line !== null)
      .join("\n"),
  };
}

export function renderRemittanceStatementEmail(input: {
  chamberName: string;
  clientName: string;
  statementNumber: string;
  statusLabel: string;
  grossFormatted: string;
  deductionsFormatted: string;
  netFormatted: string;
  bankReference?: string | null;
}): RenderedEmail {
  const refRow = input.bankReference
    ? `<tr>
        <td style="padding:8px 12px;border-top:1px solid #E1E6E3;color:#667872;font-size:13px;">Bank transfer reference</td>
        <td style="padding:8px 12px;border-top:1px solid #E1E6E3;color:#0E1B17;font-size:13px;font-weight:600;text-align:right;">${escapeHtml(input.bankReference)}</td>
      </tr>`
    : "";

  const bodyHtml = `
    <p style="margin:0 0 14px 0;">Dear ${escapeHtml(input.clientName)},</p>
    <p style="margin:0 0 16px 0;">
      Please find attached your client remittance statement <strong style="color:#0E1B17;">${escapeHtml(input.statementNumber)}</strong> (${escapeHtml(input.statusLabel)}) prepared by <strong style="color:#0E1B17;">${escapeHtml(input.chamberName)}</strong>.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px 0;background-color:#F5F6F3;border:1px solid #E1E6E3;border-radius:8px;border-collapse:collapse;">
      <tr>
        <td style="padding:8px 12px;border-bottom:1px solid #E1E6E3;color:#667872;font-size:13px;">Gross rent collected</td>
        <td style="padding:8px 12px;border-bottom:1px solid #E1E6E3;color:#0E1B17;font-size:13px;font-weight:600;text-align:right;">${escapeHtml(input.grossFormatted)}</td>
      </tr>
      <tr>
        <td style="padding:8px 12px;border-bottom:1px solid #E1E6E3;color:#667872;font-size:13px;">Fees &amp; approved deductions</td>
        <td style="padding:8px 12px;border-bottom:1px solid #E1E6E3;color:#0E1B17;font-size:13px;font-weight:600;text-align:right;">${escapeHtml(input.deductionsFormatted)}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px;color:#0E1B17;font-size:13px;font-weight:600;">Net payout to landlord</td>
        <td style="padding:10px 12px;color:#113A2F;font-family:${FONT_SERIF};font-size:18px;font-weight:600;text-align:right;">${escapeHtml(input.netFormatted)}</td>
      </tr>
      ${refRow}
    </table>
    <p style="margin:0;font-size:13px;color:#445751;">
      The complete itemised PDF statement is attached. Reply directly to this email if you need any clarification.
    </p>
  `;

  return {
    subject: `Client Remittance Statement ${input.statementNumber} — ${input.chamberName}`,
    html: renderEmailLayout({
      preheader: `Remittance statement ${input.statementNumber}: Net payout ${input.netFormatted}.`,
      chamberSubtitle: input.chamberName,
      heading: `Remittance Statement (${input.statementNumber})`,
      bodyHtml,
      footerNote: `Prepared by ${input.chamberName} via Deedly.`,
    }),
    text: [
      `Dear ${input.clientName},`,
      ``,
      `Please find attached your client remittance statement ${input.statementNumber} (${input.statusLabel}) from ${input.chamberName}.`,
      `Gross collected: ${input.grossFormatted}`,
      `Fees & deductions: ${input.deductionsFormatted}`,
      `Net payout: ${input.netFormatted}`,
      input.bankReference ? `Bank reference: ${input.bankReference}` : null,
      ``,
      `Reply to this email if you have any questions.`,
    ]
      .filter((line): line is string => line !== null)
      .join("\n"),
  };
}

export function renderTenantRentReminderEmail(input: {
  chamberName: string;
  landlordName: string;
  tenantName: string;
  propertyTitle: string;
  unitLabel: string;
  rentFormatted: string;
  dueDate: string;
  isOverdue: boolean;
  bankName?: string | null;
  bankAccountNumber?: string | null;
  bankAccountName?: string | null;
}): RenderedEmail {
  const formattedDue = formatDisplayDate(input.dueDate);
  const bankBlock =
    input.bankName && input.bankAccountNumber
      ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:16px 0 0 0;background-color:#FAF4E6;border:1px solid #E5D2A4;border-radius:8px;">
          <tr>
            <td style="padding:12px 14px;font-size:13px;line-height:1.6;color:#445751;">
              <div style="font-weight:600;color:#9A7228;margin-bottom:4px;">Client trust payment account</div>
              <div><strong>Bank:</strong> ${escapeHtml(input.bankName)}</div>
              <div><strong>Account number:</strong> ${escapeHtml(input.bankAccountNumber)}</div>
              ${input.bankAccountName ? `<div><strong>Account name:</strong> ${escapeHtml(input.bankAccountName)}</div>` : ""}
            </td>
          </tr>
        </table>`
      : "";

  const bodyHtml = `
    <p style="margin:0 0 14px 0;">Dear ${escapeHtml(input.tenantName)},</p>
    <p style="margin:0 0 14px 0;">
      This is a courtesy reminder from <strong style="color:#0E1B17;">${escapeHtml(input.chamberName)}</strong>, acting on behalf of your landlord (${escapeHtml(input.landlordName)}), regarding your tenancy at <strong style="color:#0E1B17;">${escapeHtml(input.unitLabel)}, ${escapeHtml(input.propertyTitle)}</strong>.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 14px 0;background-color:#F5F6F3;border:1px solid #E1E6E3;border-radius:8px;border-collapse:collapse;">
      <tr>
        <td style="padding:8px 12px;border-bottom:1px solid #E1E6E3;color:#667872;font-size:13px;">${input.isOverdue ? "Rent due date (overdue)" : "Current term ends"}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #E1E6E3;color:${input.isOverdue ? "#9B1C1C" : "#0E1B17"};font-size:13px;font-weight:600;text-align:right;">${escapeHtml(formattedDue)}</td>
      </tr>
      <tr>
        <td style="padding:10px 12px;color:#667872;font-size:13px;">Agreed rent</td>
        <td style="padding:10px 12px;color:#113A2F;font-family:${FONT_SERIF};font-size:18px;font-weight:600;text-align:right;">${escapeHtml(input.rentFormatted)}</td>
      </tr>
    </table>
    <p style="margin:0;font-size:13px;color:#445751;">
      ${input.isOverdue ? "Kindly remit payment at your earliest convenience and share your transfer receipt so we can issue your official receipt." : "Please arrange renewal payment ahead of the due date and share your transfer receipt so we can issue your official receipt promptly."}
    </p>
    ${bankBlock}
  `;

  return {
    subject: `${input.isOverdue ? "Rent Payment Overdue" : "Rent Renewal Reminder"} — ${input.unitLabel}, ${input.propertyTitle}`,
    html: renderEmailLayout({
      preheader: `${input.isOverdue ? "Overdue rent reminder" : "Upcoming rent renewal"} for ${input.unitLabel}, ${input.propertyTitle} (${input.rentFormatted}).`,
      chamberSubtitle: input.chamberName,
      heading: input.isOverdue ? "Rent payment reminder" : "Upcoming rent renewal",
      bodyHtml,
      footerNote: `Sent on behalf of ${input.landlordName} by ${input.chamberName}.`,
    }),
    text: [
      `Dear ${input.tenantName},`,
      ``,
      `This is a reminder from ${input.chamberName} (on behalf of ${input.landlordName}) regarding ${input.unitLabel}, ${input.propertyTitle}.`,
      `${input.isOverdue ? "Due date (overdue)" : "Term ends"}: ${formattedDue}`,
      `Agreed rent: ${input.rentFormatted}`,
      input.bankName && input.bankAccountNumber
        ? `Payment account: ${input.bankName} — ${input.bankAccountNumber}${input.bankAccountName ? ` (${input.bankAccountName})` : ""}`
        : null,
      ``,
      `Please reply with your payment reference once remitted so we can issue your official receipt.`,
    ]
      .filter((line): line is string => line !== null)
      .join("\n"),
  };
}

export function renderSupportThankYouEmail(input: {
  supporterName?: string | null;
  amountFormatted: string;
  chamberName?: string | null;
  note?: string | null;
  appUrl: string;
}): RenderedEmail {
  const firstName = input.supporterName?.trim().split(/\s+/)[0];
  const greeting = firstName ? `Dear ${firstName},` : "Hello,";
  const baseUrl = input.appUrl.replace(/\/$/, "");

  const noteBlock = input.note?.trim()
    ? `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#F5F6F3;border-left:3px solid #9A7228;border-radius:0 8px 8px 0;margin:16px 0;">
      <tr>
        <td style="padding:12px 16px;font-size:13px;line-height:1.55;color:#2E3E38;font-style:italic;">
          &ldquo;${escapeHtml(input.note.trim())}&rdquo;
        </td>
      </tr>
    </table>`
    : "";

  const chamberLine = input.chamberName?.trim()
    ? ` on behalf of <strong style="color:#0E1B17;">${escapeHtml(input.chamberName.trim())}</strong>`
    : "";

  const bodyHtml = `
    <p style="margin:0 0 14px 0;">${escapeHtml(greeting)}</p>
    <p style="margin:0 0 14px 0;line-height:1.6;">
      Thank you sincerely for supporting Deedly with your contribution of <strong style="color:#113A2F;">${escapeHtml(input.amountFormatted)}</strong>${chamberLine}.
    </p>
    <p style="margin:0 0 14px 0;line-height:1.6;">
      Deedly is built to remain 100% free and open source for legal chambers and property practitioners&mdash;with no per-unit paywalls or locked data. Voluntary contributions like yours directly cover hosting, database, and email infrastructure so we can keep improving the platform for everyone.
    </p>
    ${noteBlock}
    <p style="margin:16px 0 0 0;line-height:1.6;">
      With gratitude,<br />
      <strong style="color:#0E1B17;">Ugo.B &amp; the Deedly Open-Source Project</strong>
    </p>
  `;

  return {
    subject: "Thank you for supporting Deedly",
    html: renderEmailLayout({
      preheader: `Thank you for your ${input.amountFormatted} contribution to keep Deedly free and open source.`,
      heading: "Thank you for backing Deedly",
      bodyHtml,
      ctaLabel: "Open Deedly",
      ctaUrl: `${baseUrl}/dashboard`,
      footerNote:
        "You received this one-time thank-you note following your voluntary support contribution via Bachs.",
    }),
    text: [
      greeting,
      "",
      `Thank you sincerely for supporting Deedly with your contribution of ${input.amountFormatted}${input.chamberName?.trim() ? ` on behalf of ${input.chamberName.trim()}` : ""}.`,
      "",
      "Deedly is built to remain 100% free and open source for legal chambers and property practitioners. Voluntary contributions like yours directly cover hosting, database, and email infrastructure.",
      input.note?.trim() ? `\nYour note: "${input.note.trim()}"` : null,
      "",
      "With gratitude,",
      "Ugo.B & the Deedly Open-Source Project",
      "",
      `Open Deedly: ${baseUrl}/dashboard`,
    ]
      .filter((line): line is string => line !== null)
      .join("\n"),
  };
}

export function renderSupportOwnerNotificationEmail(input: {
  amountFormatted: string;
  supporterName?: string | null;
  supporterEmail?: string | null;
  chamberName?: string | null;
  note?: string | null;
  checkoutId?: string | null;
}): RenderedEmail {
  const detailsRows = [
    ["Amount", input.amountFormatted],
    input.supporterName?.trim() ? ["Supporter", input.supporterName.trim()] : null,
    input.supporterEmail?.trim() ? ["Email", input.supporterEmail.trim()] : null,
    input.chamberName?.trim() ? ["Chamber", input.chamberName.trim()] : null,
    input.note?.trim() ? ["Note", input.note.trim()] : null,
    input.checkoutId?.trim() ? ["Checkout ID", input.checkoutId.trim()] : null,
  ].filter((row): row is [string, string] => row !== null);

  const tableRowsHtml = detailsRows
    .map(
      ([label, val]) => `
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #E1E6E3;color:#566862;font-size:13px;width:120px;">${escapeHtml(label)}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #E1E6E3;color:#0E1B17;font-size:13px;font-weight:600;">${escapeHtml(val)}</td>
        </tr>`,
    )
    .join("");

  return {
    subject: `[Deedly] New support contribution: ${input.amountFormatted}`,
    html: renderEmailLayout({
      preheader: `New ${input.amountFormatted} contribution received via Bachs.`,
      heading: "New support contribution",
      bodyHtml: `
        <p style="margin:0 0 14px 0;">A new voluntary support payment for Deedly just completed on Bachs:</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;border:1px solid #E1E6E3;border-radius:8px;overflow:hidden;">
          <tbody>${tableRowsHtml}</tbody>
        </table>
      `,
      footerNote: "Automated maintainer alert from Deedly Bachs webhook.",
    }),
    text: [
      `New Deedly support contribution: ${input.amountFormatted}`,
      "",
      ...detailsRows.map(([k, v]) => `${k}: ${v}`),
    ].join("\n"),
  };
}
