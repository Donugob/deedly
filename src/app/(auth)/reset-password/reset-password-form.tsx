"use client";

import {
  ArrowLeft,
  CheckCircle,
  WarningCircle,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldLabel, PasswordInput } from "@/components/ui/input";
import { authClient, signIn } from "@/lib/auth-client";
import { useSubmitLock } from "@/lib/use-submit-lock";

export type ResetTokenState =
  | {
      valid: true;
      token: string;
      email: string;
      fullName: string;
      isInvite: boolean;
    }
  | {
      valid: false;
      isInvite: boolean;
    };

export function ResetPasswordForm({
  tokenState,
}: {
  tokenState: ResetTokenState;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  const { isBusy, isRedirecting, acquire, markRedirecting, release } =
    useSubmitLock();

  // Scrub single-use reset/invite token from the browser URL bar & history
  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      window.location.search.includes("token=")
    ) {
      const url = new URL(window.location.href);
      url.searchParams.delete("token");
      window.history.replaceState({}, "", url.pathname + url.search);
    }
  }, []);

  if (!tokenState.valid) {
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-xl border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] p-4">
          <WarningCircle
            size={20}
            weight="fill"
            className="mt-0.5 shrink-0 text-[var(--status-overdue-fg)]"
          />
          <div>
            <h1 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
              This link has expired or was already used
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
              {tokenState.isInvite
                ? "Password setup links expire after 72 hours and can only be used once. Ask your chamber Principal to click Resend invite in Team settings, or request a fresh reset link below."
                : "Password reset links expire after 60 minutes and can only be used once. Request a fresh link below."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <Link
            href="/forgot-password"
            className="inline-flex h-9.5 items-center justify-center rounded-lg bg-[var(--accent-chambers)] px-4 text-sm font-medium text-white transition-colors hover:bg-[var(--accent-chambers-hover)]"
          >
            Request a new link
          </Link>
          <Link
            href="/sign-in"
            className="text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
          >
            Return to sign in
          </Link>
        </div>
      </div>
    );
  }

  const { token, email, fullName, isInvite } = tokenState;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!acquire()) return;
    setError(null);

    const form = new FormData(e.currentTarget);
    const newPassword = String(form.get("newPassword") || "");
    const confirmPassword = String(form.get("confirmPassword") || "");

    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters.");
      release();
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      release();
      return;
    }

    try {
      const resetRes = await authClient.resetPassword({
        newPassword,
        token,
      });

      if (resetRes.error) {
        setError(
          resetRes.error.message ||
            "This link has expired or is no longer valid. Please request a new one.",
        );
        release();
        return;
      }

      // Attempt seamless auto-sign-in directly into the chamber dashboard
      const signInRes = await signIn.email({
        email,
        password: newPassword,
      });

      if (!signInRes.error) {
        markRedirecting();
        router.push("/dashboard");
        router.refresh();
        return;
      }

      setCompleted(true);
      release();
    } catch {
      setError("Network error while saving your password. Please try again.");
      release();
    }
  }

  if (completed) {
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-xl border border-[var(--status-active-border)] bg-[var(--status-active-bg)] p-4">
          <CheckCircle
            size={20}
            weight="fill"
            className="mt-0.5 shrink-0 text-[var(--status-active-fg)]"
          />
          <div>
            <h1 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
              {isInvite ? "Account activated" : "Password updated"}
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
              Your password for{" "}
              <strong className="text-[var(--ink-primary)]">{email}</strong> has
              been saved. You can now sign in to your chamber workspace.
            </p>
          </div>
        </div>

        <Link
          href="/sign-in"
          className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-[var(--accent-chambers)] px-4 text-sm font-medium text-white transition-colors hover:bg-[var(--accent-chambers-hover)]"
        >
          Sign in now
        </Link>
      </div>
    );
  }

  return (
    <div>
      <Link
        href="/sign-in"
        className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
      >
        <ArrowLeft size={13} weight="bold" />
        <span>Back to sign in</span>
      </Link>

      <h1 className="font-display text-[26px] leading-tight font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[28px]">
        {isInvite ? "Set your password" : "Choose a new password"}
      </h1>
      <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">
        {isInvite ? (
          <>
            Welcome, <strong className="text-[var(--ink-primary)]">{fullName}</strong>.
            Choose a password to activate{" "}
            <strong className="text-[var(--ink-primary)]">{email}</strong> on
            Deedly.
          </>
        ) : (
          <>
            Enter a new password for{" "}
            <strong className="text-[var(--ink-primary)]">{email}</strong>.
          </>
        )}
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <fieldset
          disabled={isBusy}
          className={`space-y-4 transition-opacity ${isBusy ? "opacity-75" : ""}`}
        >
          <div>
            <FieldLabel
              htmlFor="newPassword"
              required
              hint="Use at least 8 characters."
            >
              New password
            </FieldLabel>
            <PasswordInput
              id="newPassword"
              name="newPassword"
              autoComplete="new-password"
              minLength={8}
              required
              autoFocus
              placeholder="At least 8 characters"
            />
          </div>

          <div>
            <FieldLabel htmlFor="confirmPassword" required>
              Confirm password
            </FieldLabel>
            <PasswordInput
              id="confirmPassword"
              name="confirmPassword"
              autoComplete="new-password"
              minLength={8}
              required
              placeholder="Re-enter your password"
            />
          </div>
        </fieldset>

        <AnimatePresence>
          {error ? (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="flex items-start gap-2 rounded-lg border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-3 py-2.5 text-xs font-medium text-[var(--status-overdue-fg)]"
            >
              <WarningCircle
                size={15}
                weight="fill"
                className="mt-0.5 shrink-0"
              />
              <span>{error}</span>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <Button type="submit" loading={isBusy} size="lg" className="w-full">
          {isRedirecting
            ? "Opening dashboard..."
            : isBusy
              ? "Saving password..."
              : isInvite
                ? "Set password & open workspace"
                : "Save new password"}
        </Button>
      </form>
    </div>
  );
}
