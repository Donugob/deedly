"use client";

import { EnvelopeSimple, X } from "@phosphor-icons/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { resendVerificationEmailAction } from "@/modules/account/actions";

export function VerifyEmailBanner({ email }: { email: string }) {
  const { toast } = useToast();
  const [dismissed, setDismissed] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  if (dismissed) return null;

  async function handleResend() {
    if (sending) return;
    setSending(true);
    try {
      const res = await resendVerificationEmailAction();
      if (!res.ok) {
        toast({
          title: "Could not send verification email",
          description: res.error,
          tone: "error",
        });
      } else {
        setSent(true);
        toast({
          title: "Verification email sent",
          description: `Check ${email} (and spam folder) for your confirmation link.`,
        });
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)] px-4 py-3 text-xs text-[var(--ink-primary)]">
      <div className="flex items-start gap-2.5">
        <EnvelopeSimple
          size={16}
          weight="regular"
          className="mt-0.5 shrink-0 text-[var(--accent-brass)]"
        />
        <p className="leading-relaxed">
          <strong className="font-semibold">Confirm your email ({email})</strong>{" "}
          so password recovery and statutory deadline alerts always reach you.
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          loading={sending}
          disabled={sent}
          onClick={handleResend}
        >
          {sent ? "Link sent" : "Resend verification link"}
        </Button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss email verification reminder"
          className="cursor-pointer rounded-md p-1 text-[var(--ink-muted)] hover:bg-[var(--surface-ledger)] hover:text-[var(--ink-primary)]"
        >
          <X size={14} weight="bold" />
        </button>
      </div>
    </div>
  );
}
