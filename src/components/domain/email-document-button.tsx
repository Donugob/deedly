"use client";

import { EnvelopeSimple, WarningCircle } from "@phosphor-icons/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input } from "@/components/ui/input";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { useToast } from "@/components/ui/toast";
import { useSubmitLock } from "@/lib/use-submit-lock";

export function EmailDocumentButton({
  label = "Email",
  title,
  description,
  defaultEmail,
  compact = false,
  onSend,
}: {
  label?: string;
  title: string;
  description: string;
  defaultEmail?: string | null;
  compact?: boolean;
  onSend: (
    recipientEmail: string,
  ) => Promise<{ ok: true; message?: string } | { ok: false; error: string }>;
}) {
  const { toast } = useToast();
  const { isBusy, acquire, release } = useSubmitLock();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState(defaultEmail ?? "");
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setError("Enter a recipient email address.");
      return;
    }
    if (!acquire()) return;
    setError(null);

    try {
      const res = await onSend(trimmed);
      if (!res.ok) {
        setError(res.error);
        release();
        return;
      }
      toast({
        title: "Email sent",
        description: res.message || `Delivered to ${trimmed}.`,
      });
      release();
      setOpen(false);
    } catch {
      setError("Network error while sending email. Please try again.");
      release();
    }
  }

  return (
    <>
      {compact ? (
        <button
          type="button"
          onClick={() => {
            setEmail(defaultEmail ?? "");
            setError(null);
            setOpen(true);
          }}
          className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[var(--accent-chambers)] hover:underline"
        >
          <EnvelopeSimple size={14} weight="regular" />
          <span>{label}</span>
        </button>
      ) : (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => {
            setEmail(defaultEmail ?? "");
            setError(null);
            setOpen(true);
          }}
        >
          <EnvelopeSimple size={15} weight="regular" />
          <span>{label}</span>
        </Button>
      )}

      <ResponsiveSheet
        open={open}
        onClose={() => {
          if (!isBusy) setOpen(false);
        }}
        title={title}
        description={description}
        desktopVariant="modal"
        size="sm"
        dismissible={!isBusy}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <FieldLabel htmlFor="email-doc-recipient" required>
              Recipient email
            </FieldLabel>
            <Input
              id="email-doc-recipient"
              type="email"
              required
              autoFocus
              disabled={isBusy}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="recipient@example.com"
            />
          </div>

          {error ? (
            <div className="flex items-start gap-2 rounded-lg border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-3 py-2.5 text-xs font-medium text-[var(--status-overdue-fg)]">
              <WarningCircle size={15} weight="fill" className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          <div className="flex justify-end gap-2 border-t border-[var(--border-hairline)] pt-3">
            <Button
              type="button"
              variant="secondary"
              disabled={isBusy}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={isBusy}>
              <EnvelopeSimple size={15} weight="regular" />
              <span>{isBusy ? "Sending..." : "Send email"}</span>
            </Button>
          </div>
        </form>
      </ResponsiveSheet>
    </>
  );
}
