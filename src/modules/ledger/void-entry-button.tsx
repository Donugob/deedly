"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { voidLedgerGroupAction } from "./actions";

export function VoidEntryButton({
  transactionGroupId,
}: {
  transactionGroupId: string;
}) {
  const router = useRouter();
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
    router.refresh();
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-xs font-medium text-[var(--status-overdue-fg)] hover:underline"
      >
        Void
      </button>
    );
  }

  return (
    <div className="mt-2 space-y-2 rounded border border-red-200 bg-[var(--status-overdue-bg)] p-2.5 text-left">
      <p className="text-[11px] font-medium text-[var(--status-overdue-fg)]">
        Reversing appends immutable VOID_REVERSAL entries for the entire
        transaction group.
      </p>
      <Input
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Mandatory reversal reason (min 5 chars)"
        className="h-8 text-xs"
      />
      {error ? (
        <p className="text-[11px] text-[var(--status-overdue-fg)]">{error}</p>
      ) : null}
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="danger"
          size="sm"
          disabled={loading || reason.trim().length < 5}
          onClick={handleVoid}
        >
          {loading ? "Voiding..." : "Confirm void"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            setOpen(false);
            setError(null);
          }}
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}
