"use client";

import { SignOut } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth-client";

export function RevokedAccessActions() {
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    await signOut();
    router.push("/sign-in");
    router.refresh();
  }

  return (
    <div className="mt-6 space-y-3">
      <Button
        type="button"
        variant="primary"
        size="lg"
        loading={signingOut}
        onClick={handleSignOut}
        className="w-full"
      >
        <SignOut size={16} weight="regular" />
        <span>{signingOut ? "Signing out..." : "Sign out"}</span>
      </Button>

      <div className="border-t border-[var(--border-hairline)] pt-4 text-center">
        <p className="text-xs text-[var(--ink-secondary)]">
          Need your own separate workspace?{" "}
          <Link
            href="/onboarding"
            className="font-semibold text-[var(--accent-chambers)] hover:underline"
          >
            Create a new chamber
          </Link>
        </p>
      </div>
    </div>
  );
}
