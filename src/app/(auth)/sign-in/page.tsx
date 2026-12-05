"use client";

import { WarningCircle } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input, PasswordInput } from "@/components/ui/input";
import { signIn } from "@/lib/auth-client";
import { useSubmitLock } from "@/lib/use-submit-lock";

export default function SignInPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const { isBusy, isRedirecting, acquire, markRedirecting, release } =
    useSubmitLock();

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!acquire()) return;
    setError(null);

    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") || "").trim();
    const password = String(form.get("password") || "");

    try {
      const res = await signIn.email({ email, password });
      if (res.error) {
        setError(res.error.message || "Invalid email or password.");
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

  return (
    <div>
      <h1 className="font-display text-2xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)]">
        Sign in to your chamber
      </h1>
      <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">
        Access client portfolios, statutory timelines, and trust records.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <fieldset
          disabled={isBusy}
          className={`space-y-4 transition-opacity ${isBusy ? "opacity-75" : ""}`}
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
            />
          </div>

          <div>
            <FieldLabel htmlFor="password" required>
              Password
            </FieldLabel>
            <PasswordInput
              id="password"
              name="password"
              autoComplete="current-password"
              required
              placeholder="Enter your password"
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
