"use client";

import {
  ArrowLeft,
  CheckCircle,
  EnvelopeSimple,
  WarningCircle,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";

interface VerifyEmailClientProps {
  initialEmail: string;
  errorCode: string | null;
  isDone: boolean;
}

const COOLDOWN_SECONDS = 60;

export function VerifyEmailClient({
  initialEmail,
  errorCode,
  isDone,
}: VerifyEmailClientProps) {
  const [email, setEmail] = useState(initialEmail);
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  async function handleResend(e?: React.FormEvent) {
    e?.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setError("Enter the email address you used to sign up.");
      return;
    }
    if (sending || cooldown > 0) return;

    setSending(true);
    setError(null);
    setFeedback(null);

    try {
      const res = await authClient.sendVerificationEmail({
        email: trimmed,
        callbackURL: "/verify-email?done=1",
      });

      if (res.error) {
        setError(
          res.error.message ||
            "Unable to send confirmation email right now. Please try again.",
        );
      } else {
        setFeedback(
          `If an unverified account exists for ${trimmed}, a fresh confirmation link has been sent. Please check your inbox and spam folder.`,
        );
        setCooldown(COOLDOWN_SECONDS);
      }
    } catch {
      setError("Network error while sending email. Please try again.");
    } finally {
      setSending(false);
    }
  }

  // State 1: Already verified (e.g., user clicked link again without an active session)
  if (isDone && !errorCode) {
    return (
      <div>
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--status-active-bg)] text-[var(--status-active-fg)]">
          <CheckCircle size={24} weight="fill" />
        </span>

        <h1 className="mt-4 font-display text-[26px] leading-tight font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[28px]">
          Email address confirmed
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
          Your email is verified. Sign in with your password to continue to your
          chamber workspace.
        </p>

        <div className="mt-6">
          <Link
            href="/sign-in"
            className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-[var(--accent-chambers)] px-5 text-sm font-medium text-white transition-colors hover:bg-[var(--accent-chambers-hover)]"
          >
            Sign in to your chamber
          </Link>
        </div>
      </div>
    );
  }

  // State 2: Expired or invalid verification link
  if (errorCode) {
    const isExpired = errorCode.toUpperCase() === "TOKEN_EXPIRED";
    return (
      <div>
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--status-overdue-bg)] text-[var(--status-overdue-fg)]">
          <WarningCircle size={24} weight="fill" />
        </span>

        <h1 className="mt-4 font-display text-[26px] leading-tight font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[28px]">
          {isExpired
            ? "Your confirmation link has expired"
            : "This confirmation link is not valid"}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
          {isExpired
            ? "For security, email confirmation links expire after 1 hour. Enter your work email below and we will send you a fresh link."
            : "The link may have already been used or copied incompletely. Enter your work email below to request a new confirmation link."}
        </p>

        <form onSubmit={handleResend} className="mt-6 space-y-4">
          <div>
            <FieldLabel htmlFor="verify-email" required>
              Work email
            </FieldLabel>
            <Input
              id="verify-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError(null);
              }}
              placeholder="counsel@chambers.ng"
            />
          </div>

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

          <AnimatePresence>
            {feedback ? (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                className="flex items-start gap-2 rounded-lg border border-[var(--status-active-border)] bg-[var(--status-active-bg)] px-3 py-2.5 text-xs font-medium text-[var(--status-active-fg)]"
              >
                <CheckCircle
                  size={15}
                  weight="fill"
                  className="mt-0.5 shrink-0"
                />
                <span>{feedback}</span>
              </motion.div>
            ) : null}
          </AnimatePresence>

          <Button
            type="submit"
            loading={sending}
            disabled={cooldown > 0}
            size="lg"
            className="w-full"
          >
            {cooldown > 0
              ? `Resend again in ${cooldown}s`
              : "Send a fresh confirmation link"}
          </Button>
        </form>

        <div className="mt-6 border-t border-[var(--border-hairline)] pt-5 text-center text-xs text-[var(--ink-secondary)]">
          <Link
            href="/sign-in"
            className="inline-flex items-center gap-1.5 font-medium text-[var(--accent-chambers)] hover:underline"
          >
            <ArrowLeft size={13} weight="bold" />
            <span>Back to sign in</span>
          </Link>
        </div>
      </div>
    );
  }

  // State 3: Default post-sign-up "Check your inbox" screen
  return (
    <div>
      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--accent-chambers-soft)] text-[var(--accent-chambers)]">
        <EnvelopeSimple size={24} weight="regular" />
      </span>

      <h1 className="mt-4 font-display text-2xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)]">
        Check your inbox
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
        {initialEmail ? (
          <>
            We sent a confirmation link to{" "}
            <strong className="font-semibold text-[var(--ink-primary)]">
              {initialEmail}
            </strong>
            . Click the link in that email to activate your account — we&apos;ll
            sign you in automatically and take you straight to chamber setup.
          </>
        ) : (
          <>
            Click the confirmation link in the email we sent you to activate
            your account and continue to chamber setup.
          </>
        )}
      </p>

      <div className="mt-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3.5 py-3 text-xs leading-relaxed text-[var(--ink-secondary)]">
        Don&apos;t see it after a minute? Check your{" "}
        <strong className="font-medium text-[var(--ink-primary)]">
          Spam or Promotions
        </strong>{" "}
        folder, or request a new link below.
      </div>

      <form onSubmit={handleResend} className="mt-5 space-y-3">
        {!initialEmail ? (
          <div>
            <FieldLabel htmlFor="resend-email" required>
              Work email
            </FieldLabel>
            <Input
              id="resend-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError(null);
              }}
              placeholder="counsel@chambers.ng"
            />
          </div>
        ) : null}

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

        <AnimatePresence>
          {feedback ? (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="flex items-start gap-2 rounded-lg border border-[var(--status-active-border)] bg-[var(--status-active-bg)] px-3 py-2.5 text-xs font-medium text-[var(--status-active-fg)]"
            >
              <CheckCircle
                size={15}
                weight="fill"
                className="mt-0.5 shrink-0"
              />
              <span>{feedback}</span>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <Button
          type="submit"
          variant="secondary"
          loading={sending}
          disabled={cooldown > 0}
          size="lg"
          className="w-full"
        >
          {cooldown > 0
            ? `Resend confirmation email in ${cooldown}s`
            : "Resend confirmation email"}
        </Button>
      </form>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-5 text-xs text-[var(--ink-secondary)]">
        <Link
          href="/sign-up"
          className="font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:underline"
        >
          Entered the wrong email? Start over
        </Link>
        <Link
          href="/sign-in"
          className="font-semibold text-[var(--accent-chambers)] hover:underline"
        >
          Already confirmed? Sign in
        </Link>
      </div>
    </div>
  );
}
