"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FieldLabel, Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/ui/motion";
import { useToast } from "@/components/ui/toast";
import { voidLedgerGroupAction } from "./actions";

export function VoidEntryButton({
  transactionGroupId,
}: {
  transactionGroupId: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleVoid() {
    setError(null);
    setLoading(true);
    const res = await voidLedgerGroupAction(transactionGroupId, reason);
    setLoading(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setOpen(false);
    setReason("");
    toast({
      title: "Payment cancelled & reversed",
      description:
        "An offsetting reversal entry was added and the balance has been updated.",
    });
    router.refresh();
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
        className="cursor-pointer text-xs font-medium text-[var(--status-overdue-fg)] hover:underline"
      >
        Reverse
      </button>

      <ConfirmDialog
        open={open}
        onClose={() => {
          if (!loading) {
            setOpen(false);
            setError(null);
          }
        }}
        title="Cancel & reverse this payment?"
        description="To keep your client trust account audit-ready, logged payments are never erased. Cancelling adds an equal minus entry so the landlord balance and any linked management fee reset cleanly."
        confirmLabel="Cancel & reverse"
        variant="danger"
        loading={loading}
        confirmDisabled={reason.trim().length < 5}
        onConfirm={handleVoid}
      >
        <div className="space-y-2">
          <FieldLabel
            htmlFor={`void-reason-${transactionGroupId}`}
            required
            hint="Minimum 5 characters — saved permanently on the chamber audit log"
          >
            Reason for cancelling
          </FieldLabel>
          <Input
            id={`void-reason-${transactionGroupId}`}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g., Duplicate payment logged in error"
          />
          {error ? (
            <p className="text-xs font-medium text-[var(--status-overdue-fg)]">
              {error}
            </p>
          ) : null}
        </div>
      </ConfirmDialog>
    </>
  );
}
