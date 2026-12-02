"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input } from "@/components/ui/input";
import { signIn } from "@/lib/auth-client";

export default function SignInPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") || "").trim();
    const password = String(form.get("password") || "");

    const res = await signIn.email({ email, password });
    setLoading(false);

    if (res.error) {
      setError(res.error.message || "Invalid email or password.");
      return;
    }

    router.push("/");
    router.refresh();
  }

  return (
    <div>
      <h1 className="text-base font-semibold text-[var(--ink-primary)]">
        Sign in to your chamber
      </h1>
      <p className="mt-1 text-sm text-[var(--ink-secondary)]">
        Access client portfolios, statutory timelines, and trust records.
      </p>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div>
          <FieldLabel htmlFor="email" required>
            Email address
          </FieldLabel>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder="counsel@chambers.ng"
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
            autoComplete="current-password"
            required
            placeholder="••••••••"
          />
        </div>

        {error ? (
          <p className="rounded bg-[var(--status-overdue-bg)] px-3 py-2 text-xs text-[var(--status-overdue-fg)]">
            {error}
          </p>
        ) : null}

        <Button type="submit" disabled={loading} className="w-full">
          {loading ? "Signing in..." : "Sign in"}
        </Button>
      </form>

      <p className="mt-5 border-t border-[var(--border-hairline)] pt-4 text-center text-xs text-[var(--ink-secondary)]">
        New chamber?{" "}
        <Link
          href="/sign-up"
          className="font-medium text-[var(--accent-chambers)] hover:underline"
        >
          Create a workspace
        </Link>
      </p>
    </div>
  );
}
