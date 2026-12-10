"use client";

import { Sparkle, Trash } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/motion";
import { useToast } from "@/components/ui/toast";
import { useSubmitLock } from "@/lib/use-submit-lock";
import {
  clearSamplePortfolioAction,
  loadSamplePortfolioAction,
} from "@/modules/demo/actions";

export function SamplePortfolioCard({
  canLoadSample,
  hasSampleData,
}: {
  canLoadSample: boolean;
  hasSampleData: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const { isBusy, acquire, release } = useSubmitLock();
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  if (!canLoadSample && !hasSampleData) {
    return null;
  }

  async function handleLoadSample() {
    if (!acquire()) return;
    try {
      const res = await loadSamplePortfolioAction();
      if (!res.ok) {
        toast({
          title: "Could not load sample portfolio",
          description: res.error || "Please try again.",
          tone: "error",
        });
        release();
        return;
      }
      toast({
        title: "Sample portfolio loaded",
        description:
          "Explore Chief Adeyemi's 3-flat Lekki property, then clear it anytime.",
      });
      release();
      router.refresh();
    } catch {
      release();
    }
  }

  async function handleClearSample() {
    if (!acquire()) return;
    try {
      const res = await clearSamplePortfolioAction();
      if (!res.ok) {
        toast({
          title: "Could not clear sample portfolio",
          description: res.error || "Please try again.",
          tone: "error",
        });
        release();
        return;
      }
      setConfirmClearOpen(false);
      toast({
        title: "Sample portfolio cleared",
        description: "Your chamber workspace is clean and ready for real data.",
        tone: "info",
      });
      release();
      router.refresh();
    } catch {
      release();
    }
  }

  if (hasSampleData) {
    return (
      <>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)]/70 px-4 py-3 text-xs">
          <div className="flex items-center gap-2.5 text-[var(--ink-primary)]">
            <Sparkle
              size={16}
              weight="fill"
              className="shrink-0 text-[var(--accent-brass)]"
            />
            <span>
              <strong>Sample portfolio active</strong> — explore freely, then
              clear sample records when you&apos;re ready for real clients.
            </span>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={isBusy}
            onClick={() => setConfirmClearOpen(true)}
          >
            <Trash size={14} weight="regular" />
            Clear sample data
          </Button>
        </div>

        <ConfirmDialog
          open={confirmClearOpen}
          onClose={() => {
            if (!isBusy) setConfirmClearOpen(false);
          }}
          title="Clear sample portfolio?"
          description="This permanently removes the sample landlord, property, units, tenants, and any payments, remittances, notices, or documents recorded on them. Your real chamber records will not be touched."
          confirmLabel="Clear sample data"
          variant="danger"
          loading={isBusy}
          onConfirm={handleClearSample}
        />
      </>
    );
  }

  return (
    <div className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] px-5 py-4 shadow-[var(--shadow-card)] sm:flex-row sm:items-center">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-chambers-soft)] text-[var(--accent-chambers)]">
          <Sparkle size={16} weight="fill" />
        </span>
        <div>
          <p className="text-sm font-semibold text-[var(--ink-primary)]">
            Want to look around before typing real records?
          </p>
          <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
            Load a sample Lagos chamber (1 landlord, 3 flats, 2 tenants, 1 draft
            notice) — you can clear it in one click anytime.
          </p>
        </div>
      </div>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        loading={isBusy}
        onClick={handleLoadSample}
        className="shrink-0 self-start sm:self-center"
      >
        {isBusy ? "Loading sample..." : "Load sample portfolio"}
      </Button>
    </div>
  );
}
