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
      const res = await signUp.email({ name, email, password });
      if (res.error) {
        setError(res.error.message || "Unable to create account.");
        release();
        return;
      }

      markRedirecting();
      router.push("/onboarding");
      router.refresh();
    } catch {
      setError("Network error while creating account. Please try again.");
      release();
    }
  }

  return (
    <div>
      <h1 className="font-display text-2xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)]">
        Create your counsel account
      </h1>
      <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">
        Set up your credentials first, then configure your chamber workspace in
        three quick steps.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <fieldset
          disabled={isBusy}
          className={`space-y-4 transition-opacity ${isBusy ? "opacity-75" : ""}`}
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
            ? "Preparing chamber setup..."
            : isBusy
              ? "Creating account..."
              : "Continue to chamber setup"}
        </Button>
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
