import { afterEach, describe, expect, it } from "vitest";
import {
  resolveDefaultEmailFrom,
  resolvePublicAppUrl,
} from "@/lib/app-url";
import { resolveAppUrl } from "@/lib/email";
import {
  renderChamberWelcomeEmail,
  renderDailyExpiryAlertEmail,
  renderEmailVerificationEmail,
  renderPasswordResetEmail,
  renderRemittanceStatementEmail,
  renderRentReceiptEmail,
  renderTeamAddedExistingEmail,
  renderTeamInviteEmail,
  renderTenantRentReminderEmail,
} from "@/lib/email-templates";

describe("resolveAppUrl", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("ignores localhost URLs when running on Vercel and falls back to VERCEL_PROJECT_PRODUCTION_URL", () => {
    process.env.VERCEL = "1";
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
    process.env.BETTER_AUTH_URL = "http://localhost:3000";
    process.env.VERCEL_PROJECT_PRODUCTION_URL = "deedly.vercel.app";

    expect(resolveAppUrl()).toBe("https://deedly.vercel.app");
  });

  it("uses explicit NEXT_PUBLIC_APP_URL and strips trailing slash", () => {
    delete process.env.VERCEL;
    process.env.NEXT_PUBLIC_APP_URL = "https://chambers.deedly.app/";
    expect(resolveAppUrl()).toBe("https://chambers.deedly.app");
  });

  it("resolvePublicAppUrl strips trailing slash and returns empty string when unset", () => {
    delete process.env.NEXT_PUBLIC_APP_URL;
    expect(resolvePublicAppUrl()).toBe("");

    process.env.NEXT_PUBLIC_APP_URL = "https://mychambers.example/";
    expect(resolvePublicAppUrl()).toBe("https://mychambers.example");
  });

  it("resolveDefaultEmailFrom derives sender domain from NEXT_PUBLIC_APP_URL when EMAIL_FROM is unset", () => {
    delete process.env.EMAIL_FROM;
    delete process.env.VERCEL;
    process.env.NEXT_PUBLIC_APP_URL = "https://www.mychambers.example/";
    expect(resolveDefaultEmailFrom()).toBe(
      "Deedly <notifications@mychambers.example>",
    );

    process.env.EMAIL_FROM = "Chambers <hello@custom.example>";
    expect(resolveDefaultEmailFrom()).toBe("Chambers <hello@custom.example>");
  });
});

describe("Sovereign Chambers email templates", () => {
  it("renders Team Invite email with human role, 72h setup link, and XSS escaping", () => {
    const email = renderTeamInviteEmail({
      recipientName: "Barr. <script>alert(1)</script> Tunde",
      chamberName: "Okafor & Associates",
      inviterName: "Chief A. Okafor",
      role: "CLERK",
      inviteUrl: "https://deedly.app/reset-password?token=abc123&mode=invite",
      expiresHours: 72,
    });

    expect(email.subject).toContain("Okafor & Associates");
    expect(email.html).toContain(">Clerk<");
    expect(email.html).not.toContain(">CLERK<");
    expect(email.html).not.toContain("<script>");
    expect(email.html).toContain("&lt;script&gt;");
    expect(email.html).toContain("Set password &amp; join chamber");
    expect(email.html).toContain("72 hours");
    expect(email.text).toContain(
      "https://deedly.app/reset-password?token=abc123&mode=invite",
    );
  });

  it("renders Existing Member Added email with sign-in link and human role", () => {
    const email = renderTeamAddedExistingEmail({
      recipientName: "Ngozi Eze",
      chamberName: "Adeyemi Chambers",
      inviterName: "Principal Adeyemi",
      role: "ACCOUNTANT",
      signInUrl: "https://deedly.app/sign-in",
    });

    expect(email.html).toContain("Accountant");
    expect(email.html).toContain("Open chamber workspace");
    expect(email.html).toContain("https://deedly.app/sign-in");
    expect(email.text).toContain("Open this chamber workspace on Deedly:");
  });

  it("renders Password Reset email with 60-minute expiry and security disclaimer", () => {
    const email = renderPasswordResetEmail({
      recipientName: "Chinedu Obi",
      resetUrl: "https://deedly.app/api/auth/reset-password/tok123",
      expiresMinutes: 60,
    });

    expect(email.subject).toBe("Deedly password reset link");
    expect(email.html).toContain("Choose a new password");
    expect(email.html).toContain("60 minutes");
    expect(email.html).toContain("safely ignore this email");
    expect(email.text).toContain(
      "https://deedly.app/api/auth/reset-password/tok123",
    );
  });

  it("renders Chamber Welcome email for newly onboarded Principals", () => {
    const email = renderChamberWelcomeEmail({
      principalName: "Barr. Ugochukwu",
      chamberName: "Lex & Partners",
      dashboardUrl: "https://deedly.app/dashboard",
    });

    expect(email.subject).toContain("Lex & Partners");
    expect(email.html).toContain("Open chamber workspace");
    expect(email.html).toContain("https://deedly.app/dashboard");
    expect(email.text).toContain("Lex & Partners");
  });

  it("renders Daily Expiry Alert email with polished copy, smart CTA, and human Nigerian dates", () => {
    const single = renderDailyExpiryAlertEmail({
      chamberName: "Okafor Chambers",
      appUrl: "https://deedly.app",
      alerts: [
        {
          tenancyId: "ten-1",
          tenantName: "Amina Bello",
          unitLabel: "Flat 2A",
          propertyTitle: "Victoria Court",
          currentCycleEnd: "2026-12-31",
          daysRemaining: 14,
          milestoneLabel: "30-day expiry alert (14d left)",
        },
      ],
    });

    expect(single.subject).toBe(
      "[Deedly] Tenancy deadline alert: Amina Bello — Okafor Chambers",
    );
    expect(single.html).toContain("31 Dec 2026");
    expect(single.html).not.toContain("2026-12-31");
    expect(single.html).toContain("Open tenancy file");
    expect(single.html).toContain("https://deedly.app/tenancies/ten-1");
    expect(single.html).toContain("Principals only");
    expect(single.text).toContain("31 Dec 2026");

    const multi = renderDailyExpiryAlertEmail({
      chamberName: "Okafor Chambers",
      appUrl: "https://deedly.app",
      alerts: [
        {
          tenancyId: "ten-1",
          tenantName: "Amina Bello",
          unitLabel: "Flat 2A",
          propertyTitle: "Victoria Court",
          currentCycleEnd: "2026-12-31",
          daysRemaining: 14,
          milestoneLabel: "30-day expiry alert (14d left)",
        },
        {
          tenancyId: "ten-2",
          tenantName: "Tunde Bakare",
          unitLabel: "Shop 4",
          propertyTitle: "Marina Plaza",
          currentCycleEnd: "2026-11-15",
          daysRemaining: -5,
          milestoneLabel: "Expired (5d overdue)",
        },
      ],
    });

    expect(multi.subject).toBe(
      "[Deedly] 2 tenancy deadlines need attention — Okafor Chambers",
    );
    expect(multi.html).toContain("Review deadlines in Deedly");
    expect(multi.html).toContain("https://deedly.app/notices");
  });

  it("renders Email Verification, Rent Receipt, Remittance Statement, and Tenant Reminder emails cleanly", () => {
    const verify = renderEmailVerificationEmail({
      recipientName: "Barr. Adaeze",
      verifyUrl: "https://deedly.app/api/auth/verify-email?token=abc",
    });
    expect(verify.subject).toContain("Confirm your email for Deedly");
    expect(verify.html).toContain("https://deedly.app/api/auth/verify-email?token=abc");

    const receipt = renderRentReceiptEmail({
      chamberName: "Okafor Chambers",
      tenantName: "Chidi Nwosu",
      receiptNumber: "RCP-2026-0042",
      amountFormatted: "₦2,500,000.00",
      propertyTitle: "Ikoyi Court",
      unitLabel: "Flat 2A",
      transactionDate: "2026-12-08",
      periodLabel: "1 Jan 2026 – 31 Dec 2026",
    });
    expect(receipt.subject).toContain("RCP-2026-0042");
    expect(receipt.html).toContain("₦2,500,000.00");
    expect(receipt.html).toContain("8 Dec 2026");

    const remit = renderRemittanceStatementEmail({
      chamberName: "Okafor Chambers",
      clientName: "Chief Adewale",
      statementNumber: "STM-2026-0005",
      statusLabel: "Paid out",
      grossFormatted: "₦5,000,000.00",
      deductionsFormatted: "₦500,000.00",
      netFormatted: "₦4,500,000.00",
      bankReference: "NIP-998877",
    });
    expect(remit.subject).toContain("STM-2026-0005");
    expect(remit.html).toContain("₦4,500,000.00");
    expect(remit.html).toContain("NIP-998877");

    const reminder = renderTenantRentReminderEmail({
      chamberName: "Okafor Chambers",
      landlordName: "Chief Adewale",
      tenantName: "Chidi Nwosu",
      propertyTitle: "Ikoyi Court",
      unitLabel: "Flat 2A",
      rentFormatted: "₦2,500,000.00",
      dueDate: "2026-12-31",
      isOverdue: false,
      bankName: "Zenith Bank",
      bankAccountNumber: "1012345678",
      bankAccountName: "Okafor Chambers Client Trust",
    });
    expect(reminder.subject).toContain("Rent Renewal Reminder");
    expect(reminder.html).toContain("31 Dec 2026");
    expect(reminder.html).toContain("1012345678");
  });
});
