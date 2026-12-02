"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input } from "@/components/ui/input";
import { signUp } from "@/lib/auth-client";

export default function SignUpPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const form = new FormData(e.currentTarget);
    const name = String(form.get("name") || "").trim();
    const email = String(form.get("email") || "").trim();
    const password = String(form.get("password") || "");

    const res = await signUp.email({ name, email, password });
    setLoading(false);

    if (res.error) {
      setError(res.error.message || "Unable to create account.");
      return;
    }

    router.push("/onboarding");
    router.refresh();
  }

  return (
    <div>
      <h1 className="text-base font-semibold text-[var(--ink-primary)]">
        Create your counsel account
      </h1>
      <p className="mt-1 text-sm text-[var(--ink-secondary)]">
        Set up your credentials first, then configure your chamber letterhead.
      </p>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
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
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            placeholder="At least 8 characters"
          />
        </div>

        {error ? (
          <p className="rounded bg-[var(--status-overdue-bg)] px-3 py-2 text-xs text-[var(--status-overdue-fg)]">
            {error}
          </p>
        ) : null}

        <Button type="submit" disabled={loading} className="w-full">
          {loading ? "Creating account..." : "Continue to chamber setup"}
        </Button>
      </form>

      <p className="mt-5 border-t border-[var(--border-hairline)] pt-4 text-center text-xs text-[var(--ink-secondary)]">
        Already registered?{" "}
        <Link
          href="/sign-in"
          className="font-medium text-[var(--accent-chambers)] hover:underline"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
