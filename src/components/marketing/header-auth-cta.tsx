"use client";

import { ArrowRight } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { ActionLink } from "@/components/layout/nav-feedback";
import { authClient } from "@/lib/auth-client";

/**
 * Lightweight client island that keeps the public homepage 100% static/Edge-cached
 * while still upgrading the CTA to "Open dashboard" for returning signed-in users.
 */
export function HeaderAuthCta({
  variant,
}: {
  variant: "header" | "hero" | "closing";
}) {
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    let active = true;
    authClient
      .getSession()
      .then((res) => {
        if (active && res?.data?.user) {
          setSignedIn(true);
        }
      })
      .catch(() => {
        // Anonymous visitor — keep default sign-up/sign-in CTAs
      });
    return () => {
      active = false;
    };
  }, []);

  if (variant === "header") {
    return (
      <div className="flex items-center gap-2">
        {signedIn ? (
          <ActionLink href="/dashboard" size="sm">
            <span>Open dashboard</span>
            <ArrowRight size={14} weight="bold" aria-hidden="true" />
          </ActionLink>
        ) : (
          <>
            <ActionLink href="/sign-in" variant="ghost" size="sm">
              Sign in
            </ActionLink>
            <ActionLink href="/sign-up" size="sm">
              <span>Start workspace</span>
            </ActionLink>
          </>
        )}
      </div>
    );
  }

  if (variant === "closing") {
    return (
      <ActionLink
        href={signedIn ? "/dashboard" : "/sign-up"}
        variant="brass"
        size="lg"
      >
        <span>{signedIn ? "Open dashboard" : "Set up your chamber"}</span>
        <ArrowRight size={15} weight="bold" aria-hidden="true" />
      </ActionLink>
    );
  }

  return (
    <ActionLink href={signedIn ? "/dashboard" : "/sign-up"} size="lg">
      <span>
        {signedIn ? "Go to your dashboard" : "Create your chamber workspace"}
      </span>
      <ArrowRight size={15} weight="bold" aria-hidden="true" />
    </ActionLink>
  );
}
