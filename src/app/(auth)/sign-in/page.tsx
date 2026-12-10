"use client";

import {
  ArrowLeft,
  EnvelopeSimple,
  ShieldCheck,
  WarningCircle,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input, PasswordInput } from "@/components/ui/input";
import { authClient, signIn } from "@/lib/auth-client";
import { useSubmitLock } from "@/lib/use-submit-lock";

export default function SignInPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [resentNotice, setResentNotice] = useState<string | null>(null);
  const [needs2FA, setNeeds2FA] = useState(false);
  const [useBackupCode, setUseBackupCode] = useState(false);
  const [totpCode, setTotpCode] = useState("");
  const [trustDevice, setTrustDevice] = useState(true);
  const { isBusy, isRedirecting, acquire, markRedirecting, release } =
    useSubmitLock();

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!acquire()) return;
    setError(null);
    setUnverifiedEmail(null);
    setResentNotice(null);

    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") || "").trim();
    const password = String(form.get("password") || "");

    try {
      const res = await signIn.email({ email, password });
      if (res.error) {
        const isUnverified =
          res.error.code === "EMAIL_NOT_VERIFIED" ||
          (res.error.status === 403 && /verif/i.test(res.error.message || ""));
        if (isUnverified) {
          setUnverifiedEmail(email);
        } else {
          setError(res.error.message || "Invalid email or password.");
        }
        release();
        return;
      }

      const data = res.data as { twoFactorRedirect?: boolean } | null;
      if (data?.twoFactorRedirect) {
        setNeeds2FA(true);
        setTotpCode("");
        release();
        return;
      }

      markRedirecting();
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Network error while signing in. Please try again.");
      release();
    }
  }

  async function handleResendVerification() {
    if (!unverifiedEmail || resending) return;
    setResending(true);
    setResentNotice(null);
    try {
      const res = await authClient.sendVerificationEmail({
        email: unverifiedEmail,
        callbackURL: "/verify-email?done=1",
      });
      if (res.error) {
        setError(
          res.error.message ||
            "Unable to send confirmation email right now. Please try again.",
        );
      } else {
        setResentNotice(
          "Confirmation link sent — check your inbox (and spam folder).",
        );
      }
    } catch {
      setError("Network error while sending confirmation email.");
    } finally {
      setResending(false);
    }
  }

  async function handle2FASubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!acquire()) return;
    setError(null);

    const trimmed = totpCode.trim();
    try {
      const res = useBackupCode
        ? await authClient.twoFactor.verifyBackupCode({
            code: trimmed,
            trustDevice,
          })
        : await authClient.twoFactor.verifyTotp({
            code: trimmed,
            trustDevice,
          });

      if (res.error) {
        setError(
          res.error.message ||
            (useBackupCode
              ? "Invalid recovery code. Please check and try again."
              : "Invalid 6-digit code. Please check your authenticator app."),
        );
        release();
        return;
      }

      markRedirecting();
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Network error while verifying code. Please try again.");
      release();
    }
  }

  if (needs2FA) {
    return (
      <div>
        <button
          type="button"
          onClick={() => {
            setNeeds2FA(false);
            setUseBackupCode(false);
            setTotpCode("");
            setError(null);
          }}
          className="mb-4 inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
        >
          <ArrowLeft size={14} weight="bold" />
          <span>Back to sign in</span>
        </button>

        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-chambers-soft)] text-[var(--accent-chambers)]">
            <ShieldCheck size={19} weight="fill" />
          </span>
          <div>
            <h1 className="font-display text-xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)]">
              Two-factor verification
            </h1>
            <p className="text-xs text-[var(--ink-secondary)]">
              {useBackupCode
                ? "Enter one of your saved recovery backup codes."
                : "Enter the 6-digit code from your authenticator app."}
            </p>
          </div>
        </div>

        <form onSubmit={handle2FASubmit} className="mt-6 space-y-4">
          <fieldset
            disabled={isBusy}
            className={`space-y-4 transition-opacity ${isBusy ? "opacity-75" : ""}`}
          >
            <div>
              <FieldLabel htmlFor="totp-code" required>
                {useBackupCode ? "Recovery backup code" : "6-digit authenticator code"}
              </FieldLabel>
              {useBackupCode ? (
                <Input
                  id="totp-code"
                  required
                  autoFocus
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="Enter backup code"
                  className="font-mono tabular-nums"
                />
              ) : (
                <Input
                  id="totp-code"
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
              )}
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--ink-secondary)]">
              <input
                type="checkbox"
                checked={trustDevice}
                onChange={(e) => setTrustDevice(e.target.checked)}
                className="h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--accent-chambers)]"
              />
              <span>Trust this device for 30 days</span>
            </label>
          </fieldset>

          <AnimatePresence>
            {error ? (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className="flex items-start gap-2 rounded-lg border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-3 py-2.5 text-xs font-medium text-[var(--status-overdue-fg)]"
              >
                <WarningCircle size={15} weight="fill" className="mt-0.5 shrink-0" />
                <span>{error}</span>
              </motion.div>
            ) : null}
          </AnimatePresence>

          <Button
            type="submit"
            loading={isBusy}
            disabled={!useBackupCode && totpCode.length !== 6}
            size="lg"
            className="w-full"
          >
            {isRedirecting
              ? "Opening dashboard..."
              : isBusy
                ? "Verifying..."
                : "Verify & sign in"}
          </Button>
        </form>

        <div className="mt-5 border-t border-[var(--border-hairline)] pt-4 text-center">
          <button
            type="button"
            onClick={() => {
              setUseBackupCode((v) => !v);
              setTotpCode("");
              setError(null);
            }}
            className="cursor-pointer text-xs font-medium text-[var(--accent-chambers)] hover:underline"
          >
            {useBackupCode
              ? "Use 6-digit authenticator app code instead"
              : "Lost your phone? Use a recovery backup code"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-4 h-0.5 w-8 bg-[var(--accent-brass)]" />
      <h1 className="font-display text-[26px] leading-tight font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[30px]">
        Sign in to your chamber
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
        Access client portfolios, statutory timelines, and trust records.
      </p>

      <form onSubmit={handleSubmit} className="mt-7 space-y-4">
        <fieldset
          disabled={isBusy}
          className={`min-w-0 space-y-4 transition-opacity ${isBusy ? "opacity-75" : ""}`}
        >
          <div>
            <FieldLabel htmlFor="email" required>
              Work email
            </FieldLabel>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              autoFocus
              placeholder="counsel@chambers.ng"
              className="h-11"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="password"
                className="block text-xs font-medium text-[var(--ink-secondary)]"
              >
                Password
                <span className="ml-0.5 text-[var(--status-overdue-fg)]">*</span>
              </label>
              <Link
                href="/forgot-password"
                className="text-xs font-medium text-[var(--accent-chambers)] hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <PasswordInput
              id="password"
              name="password"
              autoComplete="current-password"
              required
              placeholder="Enter your password"
              className="h-11"
            />
          </div>
        </fieldset>

        <AnimatePresence>
          {unverifiedEmail ? (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="space-y-2.5 rounded-lg border border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)] px-3.5 py-3 text-xs text-[var(--ink-primary)]"
            >
              <div className="flex items-start gap-2">
                <EnvelopeSimple
                  size={15}
                  weight="fill"
                  className="mt-0.5 shrink-0 text-[var(--accent-brass)]"
                />
                <p className="leading-relaxed">
                  <strong className="font-semibold">
                    Please confirm your email address before signing in.
                  </strong>{" "}
                  We sent a confirmation link to{" "}
                  <span className="font-medium">{unverifiedEmail}</span>.
                </p>
              </div>
              {resentNotice ? (
                <p className="font-medium text-[var(--status-active-fg)]">
                  {resentNotice}
                </p>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={resending}
                  onClick={handleResendVerification}
                >
                  Resend confirmation link
                </Button>
              )}
            </motion.div>
          ) : null}
        </AnimatePresence>

        <AnimatePresence>
          {error ? (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="flex items-start gap-2 rounded-lg border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-3 py-2.5 text-xs font-medium text-[var(--status-overdue-fg)]"
            >
              <WarningCircle size={15} weight="fill" className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <Button type="submit" loading={isBusy} size="lg" className="w-full">
          {isRedirecting
            ? "Opening dashboard..."
            : isBusy
              ? "Signing in..."
              : "Sign in"}
        </Button>
      </form>

      <p className="mt-6 border-t border-[var(--border-hairline)] pt-5 text-center text-xs text-[var(--ink-secondary)]">
        Setting up a new law firm?{" "}
        <Link
          href="/sign-up"
          className="font-semibold text-[var(--accent-chambers)] hover:underline"
        >
          Create a workspace
        </Link>
      </p>
    </div>
  );
}
