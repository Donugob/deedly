"use client";

import {
  ArrowLeft,
  CheckCircle,
  WarningCircle,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import { useSubmitLock } from "@/lib/use-submit-lock";

export default function ForgotPasswordPage() {
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { isBusy, acquire, release } = useSubmitLock();

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!acquire()) return;
    setError(null);

    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") || "").trim().toLowerCase();

    if (!email) {
      setError("Enter your work email address.");
      release();
      return;
    }

    try {
      const redirectTo = `${window.location.origin}/reset-password`;
      const res = await authClient.requestPasswordReset({
        email,
        redirectTo,
      });
      if (res.error) {
        setError(
          res.error.message ||
            "Unable to send reset link right now. Please try again.",
        );
        release();
        return;
      }
      setSubmittedEmail(email);
      release();
    } catch {
      setError("Network error while sending reset link. Please try again.");
      release();
    }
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

      {submittedEmail ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-[var(--status-active-border)] bg-[var(--status-active-bg)] p-4">
            <CheckCircle
              size={20}
              weight="fill"
              className="mt-0.5 shrink-0 text-[var(--status-active-fg)]"
            />
            <div>
              <h1 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
                Check your inbox
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                If an account exists for{" "}
                <strong className="text-[var(--ink-primary)]">
                  {submittedEmail}
                </strong>
                , we&apos;ve sent a password reset link that expires in 60
                minutes. Check your spam or junk folder if it does not arrive
                within a minute.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setSubmittedEmail(null)}
            >
              Try another email
            </Button>
            <Link
              href="/sign-in"
              className="text-xs font-semibold text-[var(--accent-chambers)] hover:underline"
            >
              Return to sign in
            </Link>
          </div>
        </div>
      ) : (
        <>
          <h1 className="font-display text-[26px] leading-tight font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[28px]">
            Reset your password
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
            Enter the work email address on your Deedly account and we&apos;ll
            send you a secure reset link.
          </p>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            <fieldset
              disabled={isBusy}
              className={`min-w-0 space-y-4 transition-opacity ${isBusy ? "opacity-75" : ""}`}
            >
              <div>
                <FieldLabel htmlFor="reset-email" required>
                  Work email
                </FieldLabel>
                <Input
                  id="reset-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  autoFocus
                  placeholder="counsel@chambers.ng"
                  className="h-11"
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
              {isBusy ? "Sending reset link..." : "Send reset link"}
            </Button>
          </form>
        </>
      )}
    </div>
  );
}
