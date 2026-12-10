"use client";

import {
  CheckCircle,
  Compass,
  Copy,
  Desktop,
  DownloadSimple,
  EnvelopeSimple,
  Key,
  ShieldCheck,
  SignOut,
  WarningCircle,
} from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input, PasswordInput } from "@/components/ui/input";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { useToast } from "@/components/ui/toast";
import { authClient } from "@/lib/auth-client";
import { formatDisplayDate } from "@/lib/dates";
import { useSubmitLock } from "@/lib/use-submit-lock";
import {
  resendVerificationEmailAction,
  updateProfileAction,
} from "./actions";

interface SessionItem {
  id: string;
  token: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  createdAt: string | Date;
  updatedAt: string | Date;
  expiresAt: string | Date;
}

function parseDeviceLabel(ua?: string | null): string {
  if (!ua) return "Web browser";
  const browser = ua.includes("Edg/")
    ? "Microsoft Edge"
    : ua.includes("Chrome/")
      ? "Chrome"
      : ua.includes("Firefox/")
        ? "Firefox"
        : ua.includes("Safari/")
          ? "Safari"
          : "Browser";
  const os = ua.includes("iPhone") || ua.includes("iPad")
    ? "iOS"
    : ua.includes("Android")
      ? "Android"
      : ua.includes("Mac OS X")
        ? "macOS"
        : ua.includes("Windows")
          ? "Windows"
          : ua.includes("Linux")
            ? "Linux"
            : "";
  return os ? `${browser} on ${os}` : browser;
}

function extractTotpSecret(uri: string): string | null {
  try {
    return new URL(uri).searchParams.get("secret");
  } catch {
    return null;
  }
}

export function AccountManager({
  user,
  currentSessionToken,
}: {
  user: {
    fullName: string;
    email: string;
    emailVerified: boolean;
    scnNumber: string | null;
    twoFactorEnabled: boolean;
  };
  currentSessionToken: string | null;
}) {
  const router = useRouter();
  const { toast } = useToast();

  // 1. Profile state
  const profileLock = useSubmitLock();
  const [profileError, setProfileError] = useState<string | null>(null);
  const [resendingVerify, setResendingVerify] = useState(false);

  // 2. Password state
  const passwordLock = useSubmitLock();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [revokeOthersOnPasswordChange, setRevokeOthersOnPasswordChange] =
    useState(true);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // 3. 2FA state
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(
    user.twoFactorEnabled,
  );
  const [setupOpen, setSetupOpen] = useState(false);
  const [setupStep, setSetupStep] = useState<"password" | "verify" | "backup">(
    "password",
  );
  const [setupPassword, setSetupPassword] = useState("");
  const [totpQrDataUrl, setTotpQrDataUrl] = useState<string | null>(null);
  const [totpSecret, setTotpSecret] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [twoFaBusy, setTwoFaBusy] = useState(false);
  const [twoFaError, setTwoFaError] = useState<string | null>(null);

  const [disableOpen, setDisableOpen] = useState(false);
  const [disableMode, setDisableMode] = useState<"disable" | "regen">("disable");
  const [disablePassword, setDisablePassword] = useState("");

  // 4. Sessions state
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [revokingToken, setRevokingToken] = useState<string | null>(null);

  const loadSessions = useCallback(async () => {
    setSessionsLoading(true);
    try {
      const res = await authClient.listSessions();
      if (Array.isArray(res.data)) {
        setSessions(res.data as SessionItem[]);
      }
    } catch {
      // ignore non-fatal list error
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  async function handleProfileSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!profileLock.acquire()) return;
    setProfileError(null);

    const formData = new FormData(e.currentTarget);
    try {
      const res = await updateProfileAction(formData);
      if (!res.ok) {
        setProfileError(res.error);
        profileLock.release();
        return;
      }
      toast({
        title: "Profile updated",
        description: "Your name and enrollment details have been saved.",
      });
      profileLock.release();
      router.refresh();
    } catch {
      setProfileError("Network error while saving profile.");
      profileLock.release();
    }
  }

  async function handleResendVerification() {
    if (resendingVerify) return;
    setResendingVerify(true);
    try {
      const res = await resendVerificationEmailAction();
      if (!res.ok) {
        toast({ title: "Could not send email", description: res.error, tone: "error" });
      } else {
        toast({
          title: "Verification email sent",
          description: res.message ?? `Check ${user.email} for your verification link.`,
        });
      }
    } finally {
      setResendingVerify(false);
    }
  }

  async function handlePasswordSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!passwordLock.acquire()) return;
    setPasswordError(null);

    if (newPassword.length < 8) {
      setPasswordError("New password must be at least 8 characters.");
      passwordLock.release();
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match.");
      passwordLock.release();
      return;
    }

    try {
      const res = await authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: revokeOthersOnPasswordChange,
      });
      if (res.error) {
        setPasswordError(res.error.message || "Unable to change password.");
        passwordLock.release();
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast({
        title: "Password updated",
        description: revokeOthersOnPasswordChange
          ? "Your password has been changed and other devices were signed out."
          : "Your password has been changed.",
      });
      passwordLock.release();
      void loadSessions();
    } catch {
      setPasswordError("Network error while updating password.");
      passwordLock.release();
    }
  }

  async function handleStart2FA(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (twoFaBusy) return;
    setTwoFaError(null);
    setTwoFaBusy(true);

    try {
      const res = await authClient.twoFactor.enable({
        password: setupPassword,
      });
      const data = res.data;
      if (res.error || !data || !("totpURI" in data) || !data.totpURI) {
        setTwoFaError(
          res.error?.message || "Invalid password or unable to initialize 2FA.",
        );
        setTwoFaBusy(false);
        return;
      }

      const qrUrl = await QRCode.toDataURL(data.totpURI, {
        width: 220,
        margin: 1,
        color: { dark: "#113A2F", light: "#FFFFFF" },
      });
      setTotpQrDataUrl(qrUrl);
      setTotpSecret(extractTotpSecret(data.totpURI));
      setBackupCodes(data.backupCodes ?? []);
      setSetupPassword("");
      setSetupStep("verify");
    } catch {
      setTwoFaError("Unable to start two-factor setup. Please try again.");
    } finally {
      setTwoFaBusy(false);
    }
  }

  async function handleVerify2FA(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (twoFaBusy) return;
    setTwoFaError(null);
    setTwoFaBusy(true);

    try {
      const res = await authClient.twoFactor.verifyTotp({
        code: totpCode.trim(),
      });
      if (res.error) {
        setTwoFaError(
          res.error.message || "Invalid 6-digit code. Please check your authenticator app.",
        );
        setTwoFaBusy(false);
        return;
      }

      setTwoFactorEnabled(true);
      setTotpCode("");
      setSetupStep("backup");
      toast({
        title: "Two-factor authentication enabled",
        description: "Save your recovery backup codes in a safe place.",
      });
      router.refresh();
    } catch {
      setTwoFaError("Unable to verify authenticator code.");
    } finally {
      setTwoFaBusy(false);
    }
  }

  async function handleManage2FA(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (twoFaBusy) return;
    setTwoFaError(null);
    setTwoFaBusy(true);

    try {
      if (disableMode === "disable") {
        const res = await authClient.twoFactor.disable({
          password: disablePassword,
        });
        if (res.error) {
          setTwoFaError(res.error.message || "Incorrect password.");
          setTwoFaBusy(false);
          return;
        }
        setTwoFactorEnabled(false);
        setDisablePassword("");
        setDisableOpen(false);
        toast({
          title: "Two-factor authentication disabled",
          description: "Your account now signs in with email and password only.",
          tone: "info",
        });
        router.refresh();
      } else {
        const res = await authClient.twoFactor.generateBackupCodes({
          password: disablePassword,
        });
        if (res.error || !res.data?.backupCodes) {
          setTwoFaError(res.error?.message || "Incorrect password.");
          setTwoFaBusy(false);
          return;
        }
        setBackupCodes(res.data.backupCodes);
        setDisablePassword("");
        setDisableOpen(false);
        setSetupStep("backup");
        setSetupOpen(true);
        toast({
          title: "New backup codes generated",
          description: "Your previous recovery codes have been invalidated.",
        });
      }
    } catch {
      setTwoFaError("Unable to update two-factor settings.");
    } finally {
      setTwoFaBusy(false);
    }
  }

  function handleDownloadBackupCodes() {
    const content = [
      `Deedly Two-Factor Recovery Codes`,
      `Account: ${user.email}`,
      `Generated: ${new Date().toISOString()}`,
      ``,
      `Each code can be used once if you lose access to your authenticator app:`,
      ...backupCodes,
    ].join("\n");
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "deedly-recovery-codes.txt";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleRevokeSession(token: string) {
    setRevokingToken(token);
    try {
      const res = await authClient.revokeSession({ token });
      if (res.error) {
        toast({ title: "Could not sign out device", description: res.error.message, tone: "error" });
      } else {
        toast({ title: "Device signed out" });
        await loadSessions();
      }
    } finally {
      setRevokingToken(null);
    }
  }

  async function handleRevokeOtherSessions() {
    setRevokingToken("ALL_OTHERS");
    try {
      const res = await authClient.revokeOtherSessions();
      if (res.error) {
        toast({ title: "Could not sign out other devices", description: res.error.message, tone: "error" });
      } else {
        toast({ title: "Other devices signed out" });
        await loadSessions();
      }
    } finally {
      setRevokingToken(null);
    }
  }

  const otherSessionsCount = sessions.filter(
    (s) => s.token !== currentSessionToken,
  ).length;

  return (
    <div className="space-y-6">
      {/* 1. Profile & Enrollment */}
      <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
          <div>
            <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
              Profile &amp; enrollment
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
              Your name appears on receipts, statutory notices, and audit logs you record.
            </p>
          </div>
          {user.emailVerified ? (
            <Badge tone="active">Email verified</Badge>
          ) : (
            <Badge tone="watch">Email unverified</Badge>
          )}
        </div>

        <form onSubmit={handleProfileSubmit} className="mt-5 space-y-4">
          <fieldset
            disabled={profileLock.isBusy}
            className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          >
            <div>
              <FieldLabel htmlFor="account-fullName" required>
                Full name
              </FieldLabel>
              <Input
                id="account-fullName"
                name="fullName"
                required
                defaultValue={user.fullName}
              />
            </div>

            <div>
              <FieldLabel
                htmlFor="account-scnNumber"
                hint="Optional — Supreme Court Enrollment Number for legal counsel"
              >
                SCN number
              </FieldLabel>
              <Input
                id="account-scnNumber"
                name="scnNumber"
                defaultValue={user.scnNumber ?? ""}
                placeholder="e.g., SCN012345"
                className="font-mono tabular-nums"
              />
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3.5 py-3">
            <div className="min-w-0">
              <p className="text-xs text-[var(--ink-muted)]">Work email</p>
              <p className="truncate text-sm font-medium text-[var(--ink-primary)]">
                {user.email}
              </p>
            </div>
            {!user.emailVerified ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={resendingVerify}
                onClick={handleResendVerification}
              >
                <EnvelopeSimple size={14} weight="regular" />
                <span>Resend verification</span>
              </Button>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--status-active-fg)]">
                <CheckCircle size={14} weight="fill" />
                Verified
              </span>
            )}
          </div>

          {profileError ? (
            <div className="flex items-start gap-2 rounded-lg border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--status-overdue-fg)]">
              <WarningCircle size={15} weight="fill" className="mt-0.5 shrink-0" />
              <span>{profileError}</span>
            </div>
          ) : null}

          <div className="flex justify-end border-t border-[var(--border-hairline)] pt-4">
            <Button type="submit" loading={profileLock.isBusy}>
              {profileLock.isBusy ? "Saving..." : "Save profile"}
            </Button>
          </div>
        </form>
      </section>

      {/* 2. Two-Factor Authentication */}
      <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-[var(--accent-chambers)]">
              <ShieldCheck size={18} weight={twoFactorEnabled ? "fill" : "regular"} />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
                  Two-factor authentication (Authenticator app)
                </h2>
                <Badge tone={twoFactorEnabled ? "active" : "neutral"}>
                  {twoFactorEnabled ? "Enabled" : "Off"}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                Protect client trust records with a 6-digit code from Google
                Authenticator, Apple Passwords, or Authy when signing in.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
            {twoFactorEnabled ? (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setTwoFaError(null);
                    setDisablePassword("");
                    setDisableMode("regen");
                    setDisableOpen(true);
                  }}
                >
                  Regenerate backup codes
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    setTwoFaError(null);
                    setDisablePassword("");
                    setDisableMode("disable");
                    setDisableOpen(true);
                  }}
                >
                  Disable 2FA
                </Button>
              </>
            ) : (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setTwoFaError(null);
                  setSetupPassword("");
                  setTotpCode("");
                  setSetupStep("password");
                  setSetupOpen(true);
                }}
              >
                <ShieldCheck size={15} weight="regular" />
                <span>Enable 2FA</span>
              </Button>
            )}
          </div>
        </div>
      </section>

      {/* 3. Change Password */}
      <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-5 sm:p-6">
        <div className="border-b border-[var(--border-hairline)] pb-4">
          <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
            Change password
          </h2>
          <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
            Use a strong password of at least 8 characters unique to your chamber account.
          </p>
        </div>

        <form onSubmit={handlePasswordSubmit} className="mt-5 space-y-4">
          <fieldset disabled={passwordLock.isBusy} className="space-y-4">
            <div>
              <FieldLabel htmlFor="pw-current" required>
                Current password
              </FieldLabel>
              <PasswordInput
                id="pw-current"
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="pw-new" required>
                  New password
                </FieldLabel>
                <PasswordInput
                  id="pw-new"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 8 characters"
                />
              </div>
              <div>
                <FieldLabel htmlFor="pw-confirm" required>
                  Confirm new password
                </FieldLabel>
                <PasswordInput
                  id="pw-confirm"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--ink-secondary)]">
              <input
                type="checkbox"
                checked={revokeOthersOnPasswordChange}
                onChange={(e) =>
                  setRevokeOthersOnPasswordChange(e.target.checked)
                }
                className="h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--accent-chambers)]"
              />
              <span>Sign out all other devices after changing password</span>
            </label>
          </fieldset>

          {passwordError ? (
            <div className="flex items-start gap-2 rounded-lg border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--status-overdue-fg)]">
              <WarningCircle size={15} weight="fill" className="mt-0.5 shrink-0" />
              <span>{passwordError}</span>
            </div>
          ) : null}

          <div className="flex justify-end border-t border-[var(--border-hairline)] pt-4">
            <Button type="submit" loading={passwordLock.isBusy}>
              <Key size={15} weight="regular" />
              <span>{passwordLock.isBusy ? "Updating..." : "Update password"}</span>
            </Button>
          </div>
        </form>
      </section>

      {/* 4. Active Sessions */}
      <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
          <div>
            <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
              Active devices &amp; sessions
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
              Review browsers currently signed into your Deedly account.
            </p>
          </div>
          {otherSessionsCount > 0 ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={revokingToken === "ALL_OTHERS"}
              onClick={handleRevokeOtherSessions}
            >
              <SignOut size={14} weight="regular" />
              <span>Sign out other devices ({otherSessionsCount})</span>
            </Button>
          ) : null}
        </div>

        <div className="mt-4 divide-y divide-[var(--border-hairline)]">
          {sessionsLoading ? (
            <p className="py-4 text-xs text-[var(--ink-muted)]">
              Loading active sessions...
            </p>
          ) : sessions.length === 0 ? (
            <p className="py-4 text-xs text-[var(--ink-muted)]">
              No active sessions found.
            </p>
          ) : (
            sessions.map((s) => {
              const isCurrent = s.token === currentSessionToken;
              const createdIso = new Date(s.createdAt).toISOString().slice(0, 10);
              return (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-canvas)] text-[var(--ink-secondary)]">
                      <Desktop size={16} weight="regular" />
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium text-[var(--ink-primary)]">
                          {parseDeviceLabel(s.userAgent)}
                        </p>
                        {isCurrent ? (
                          <Badge tone="active">This device</Badge>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                        {s.ipAddress ? `IP ${s.ipAddress} · ` : ""}
                        Signed in {formatDisplayDate(createdIso)}
                      </p>
                    </div>
                  </div>
                  {!isCurrent ? (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      loading={revokingToken === s.token}
                      onClick={() => handleRevokeSession(s.token)}
                    >
                      Sign out
                    </Button>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* 5. Workspace Tour Replay */}
      <section className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-[var(--accent-chambers)]">
            <Compass size={18} weight="regular" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
              Workspace walkthrough
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
              Revisit the 1-minute guided tour of Deedly&apos;s portfolio
              structure, trust accounting, and shortcuts anytime.
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() =>
            window.dispatchEvent(new CustomEvent("deedly:open-tour"))
          }
          className="shrink-0 self-start sm:self-center"
        >
          <Compass size={15} weight="regular" />
          <span>Replay workspace tour</span>
        </Button>
      </section>

      {/* Enable 2FA & Backup Codes Sheet */}
      <ResponsiveSheet
        open={setupOpen}
        onClose={() => {
          if (!twoFaBusy) setSetupOpen(false);
        }}
        title={
          setupStep === "password"
            ? "Enable two-factor authentication"
            : setupStep === "verify"
              ? "Scan QR code in your authenticator"
              : "Save your recovery backup codes"
        }
        description={
          setupStep === "password"
            ? "Confirm your password to generate a private authenticator key."
            : setupStep === "verify"
              ? "Scan this QR code with Google Authenticator, Apple Passwords, or Authy, then enter the 6-digit code."
              : "Store these one-time recovery codes securely. Each code works once if you lose your phone."
        }
        desktopVariant="modal"
        size="sm"
        dismissible={!twoFaBusy}
      >
        {setupStep === "password" ? (
          <form onSubmit={handleStart2FA} className="space-y-4">
            <div>
              <FieldLabel htmlFor="tfa-start-pw" required>
                Current password
              </FieldLabel>
              <PasswordInput
                id="tfa-start-pw"
                required
                autoFocus
                value={setupPassword}
                onChange={(e) => setSetupPassword(e.target.value)}
              />
            </div>
            {twoFaError ? (
              <p className="text-xs font-medium text-[var(--status-overdue-fg)]">
                {twoFaError}
              </p>
            ) : null}
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                disabled={twoFaBusy}
                onClick={() => setSetupOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" loading={twoFaBusy}>
                Continue
              </Button>
            </div>
          </form>
        ) : setupStep === "verify" ? (
          <form onSubmit={handleVerify2FA} className="space-y-4">
            {totpQrDataUrl ? (
              <div className="flex flex-col items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-white p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={totpQrDataUrl}
                  alt="Authenticator QR code"
                  width={192}
                  height={192}
                  decoding="async"
                  className="h-48 w-48"
                />
                {totpSecret ? (
                  <div className="flex items-center gap-2 rounded-lg bg-[var(--surface-canvas)] px-3 py-1.5">
                    <code className="font-mono text-xs tracking-wider text-[var(--ink-primary)]">
                      {totpSecret}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(totpSecret);
                        toast({ title: "Secret key copied" });
                      }}
                      className="cursor-pointer text-[var(--accent-chambers)] hover:opacity-80"
                      title="Copy manual key"
                    >
                      <Copy size={14} weight="regular" />
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}

            <div>
              <FieldLabel htmlFor="tfa-code" required>
                6-digit verification code
              </FieldLabel>
              <Input
                id="tfa-code"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                autoFocus
                value={totpCode}
                onChange={(e) =>
                  setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                placeholder="000000"
                className="font-mono text-center text-lg tracking-[0.35em] tabular-nums"
              />
            </div>

            {twoFaError ? (
              <p className="text-xs font-medium text-[var(--status-overdue-fg)]">
                {twoFaError}
              </p>
            ) : null}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                disabled={twoFaBusy}
                onClick={() => setSetupOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                loading={twoFaBusy}
                disabled={totpCode.length !== 6}
              >
                Verify &amp; activate
              </Button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-3.5 font-mono text-xs tabular-nums text-[var(--ink-primary)]">
              {backupCodes.map((code) => (
                <div
                  key={code}
                  className="rounded-md bg-[var(--surface-ledger)] px-2.5 py-1.5 text-center"
                >
                  {code}
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  void navigator.clipboard?.writeText(backupCodes.join("\n"));
                  toast({ title: "Recovery codes copied" });
                }}
              >
                <Copy size={14} weight="regular" />
                <span>Copy all</span>
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleDownloadBackupCodes}
              >
                <DownloadSimple size={14} weight="regular" />
                <span>Download .txt</span>
              </Button>
            </div>
            <div className="flex justify-end border-t border-[var(--border-hairline)] pt-3">
              <Button type="button" onClick={() => setSetupOpen(false)}>
                I have saved my codes
              </Button>
            </div>
          </div>
        )}
      </ResponsiveSheet>

      {/* Disable 2FA / Regenerate Backup Codes Sheet */}
      <ResponsiveSheet
        open={disableOpen}
        onClose={() => {
          if (!twoFaBusy) setDisableOpen(false);
        }}
        title={
          disableMode === "disable"
            ? "Disable two-factor authentication?"
            : "Regenerate recovery backup codes"
        }
        description={
          disableMode === "disable"
            ? "Enter your password to turn off 2FA on your account."
            : "Enter your password to replace your existing recovery codes with a fresh set."
        }
        desktopVariant="modal"
        size="sm"
        dismissible={!twoFaBusy}
      >
        <form onSubmit={handleManage2FA} className="space-y-4">
          <div>
            <FieldLabel htmlFor="tfa-manage-pw" required>
              Current password
            </FieldLabel>
            <PasswordInput
              id="tfa-manage-pw"
              required
              autoFocus
              value={disablePassword}
              onChange={(e) => setDisablePassword(e.target.value)}
            />
          </div>
          {twoFaError ? (
            <p className="text-xs font-medium text-[var(--status-overdue-fg)]">
              {twoFaError}
            </p>
          ) : null}
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              disabled={twoFaBusy}
              onClick={() => setDisableOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant={disableMode === "disable" ? "danger" : "primary"}
              loading={twoFaBusy}
            >
              {disableMode === "disable" ? "Disable 2FA" : "Generate new codes"}
            </Button>
          </div>
        </form>
      </ResponsiveSheet>
    </div>
  );
}
