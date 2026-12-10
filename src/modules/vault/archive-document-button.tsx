"use client";

import { Archive } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/motion";
import { useToast } from "@/components/ui/toast";
import { archiveDocumentAction } from "./actions";

export function ArchiveDocumentButton({
  documentId,
  fileName,
}: {
  documentId: string;
  fileName: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleConfirm() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await archiveDocumentAction(documentId);
      if (!res.ok) {
        toast({
          title: "Could not archive document",
          description: res.error,
          tone: "error",
        });
        setBusy(false);
        return;
      }
      setOpen(false);
      setBusy(false);
      toast({
        title: "Document archived",
        description: `${fileName} has been removed from active vault listings.`,
        tone: "info",
      });
      router.refresh();
    } catch {
      toast({
        title: "Network error",
        description: "Unable to archive document right now.",
        tone: "error",
      });
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-2.5 text-xs font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--status-overdue-border)] hover:text-[var(--status-overdue-fg)]"
        title="Archive document"
      >
        <Archive size={13} weight="regular" />
        <span>Archive</span>
      </button>

      <ConfirmDialog
        open={open}
        onClose={() => {
          if (!busy) setOpen(false);
        }}
        title={`Archive "${fileName}"?`}
        description="This hides the file from active document lists and disables downloads while preserving the upload and archive record in your chamber's activity history."
        confirmLabel="Archive document"
        variant="danger"
        loading={busy}
        onConfirm={handleConfirm}
      />
    </>
  );
}
