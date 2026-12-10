"use client";

import { CheckCircle, WarningCircle } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input, PasswordInput } from "@/components/ui/input";
import { signUp } from "@/lib/auth-client";
import { useSubmitLock } from "@/lib/use-submit-lock";

export default function SignUpPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { isBusy, isRedirecting, acquire, markRedirecting, release } =
    useSubmitLock();

  const hasMinLength = password.length >= 8;
  const hasLetterAndNumber = /[A-Za-z]/.test(password) && /\d/.test(password);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!acquire()) return;
    setError(null);

    const form = new FormData(e.currentTarget);
    const name = String(form.get("name") || "").trim();
    const email = String(form.get("email") || "").trim();

    try {
      const res = await signUp.email({
        name,
        email,
        password,
        callbackURL: "/verify-email?done=1",
      });
      if (res.error) {
        setError(res.error.message || "Unable to create account.");
        release();
        return;
      }

      markRedirecting();
      router.push(`/verify-email?email=${encodeURIComponent(email)}`);
      router.refresh();
    } catch {
      setError("Network error while creating account. Please try again.");
      release();
    }
  }

  return (
    <div>
      <div className="mb-4 h-0.5 w-8 bg-[var(--accent-brass)]" />
      <h1 className="font-display text-[26px] leading-tight font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[30px]">
        Create your counsel account
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
        Create your credentials, confirm your email, then configure your chamber
        workspace in three quick steps.
      </p>

      <form onSubmit={handleSubmit} className="mt-7 space-y-4">
        <fieldset
          disabled={isBusy}
          className={`min-w-0 space-y-4 transition-opacity ${isBusy ? "opacity-75" : ""}`}
        >
          <div>
            <FieldLabel htmlFor="name" required>
              Full name
            </FieldLabel>
            <Input
              id="name"
              name="name"
              type="text"
              autoComplete="name"
              required
              autoFocus
              placeholder="Adaeze Okafor, Esq."
              className="h-11"
            />
          </div>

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
              placeholder="a.okafor@chambers.ng"
              className="h-11"
            />
          </div>

          <div>
            <FieldLabel htmlFor="password" required>
              Password
            </FieldLabel>
            {/* Placed above input so mobile keyboards never cover guidance */}
            <div className="mb-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
              <span
                className={`inline-flex items-center gap-1 transition-colors ${
                  hasMinLength
                    ? "font-medium text-[var(--status-active-fg)]"
                    : "text-[var(--ink-muted)]"
                }`}
              >
                <CheckCircle
                  size={12}
                  weight={hasMinLength ? "fill" : "regular"}
                />
                At least 8 characters
              </span>
              <span
                className={`inline-flex items-center gap-1 transition-colors ${
                  hasLetterAndNumber
                    ? "font-medium text-[var(--status-active-fg)]"
                    : "text-[var(--ink-muted)]"
                }`}
              >
                <CheckCircle
                  size={12}
                  weight={hasLetterAndNumber ? "fill" : "regular"}
                />
                Letters &amp; numbers recommended
              </span>
            </div>
            <PasswordInput
              id="password"
              name="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create a strong password"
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
              <WarningCircle size={15} weight="fill" className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <Button type="submit" loading={isBusy} size="lg" className="w-full">
          {isRedirecting
            ? "Check your inbox..."
            : isBusy
              ? "Creating account..."
              : "Create account"}
        </Button>
        <p className="text-center text-[11px] text-[var(--ink-muted)]">
          Free and open source forever — no credit card required.
        </p>
      </form>

      <p className="mt-6 border-t border-[var(--border-hairline)] pt-5 text-center text-xs text-[var(--ink-secondary)]">
        Already registered?{" "}
        <Link
          href="/sign-in"
          className="font-semibold text-[var(--accent-chambers)] hover:underline"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
