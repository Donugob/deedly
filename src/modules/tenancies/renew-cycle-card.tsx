"use client";

import { ArrowsClockwise, WarningCircle } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CurrencyInput, FieldLabel, Input } from "@/components/ui/input";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { useToast } from "@/components/ui/toast";
import { formatDateRange, formatDisplayDate } from "@/lib/dates";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { openNextRentCycleAction } from "./actions";

export function RenewCycleCard({
  tenancyId,
  tenantName,
  tenancyType,
  currency,
  defaultRentMajor,
  lastPaidCycleNumber,
  lastPaidThroughDate,
  suggestedNextStart,
  suggestedNextEnd,
}: {
  tenancyId: string;
  tenantName: string;
  tenancyType: string;
  currency: string;
  defaultRentMajor: string;
  lastPaidCycleNumber: number | null;
  lastPaidThroughDate: string | null;
  suggestedNextStart: string;
  suggestedNextEnd: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const { isBusy, acquire, release } = useSubmitLock();
  const [open, setOpen] = useState(false);
  const [rentMajor, setRentMajor] = useState(defaultRentMajor);
  const [customEnd, setCustomEnd] = useState(suggestedNextEnd);
  const [error, setError] = useState<string | null>(null);

  const nextCycleNumber = (lastPaidCycleNumber ?? 0) + 1;
  const isFixedTerm = tenancyType === "FIXED_TERM";

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!acquire()) return;
    setError(null);

    const formData = new FormData();
    formData.set("agreedRentMajor", rentMajor);
    if (customEnd && customEnd !== suggestedNextEnd) {
      formData.set("customPeriodEnd", customEnd);
    } else if (isFixedTerm && customEnd) {
      formData.set("customPeriodEnd", customEnd);
    }
    formData.set("reason", "Lease renewal");

    try {
      const res = await openNextRentCycleAction(tenancyId, formData);
      if (!res.ok) {
        setError(res.error);
        release();
        return;
      }
      toast({
        title: `Cycle #${res.cycleNumber} opened`,
        description: `You can now record renewal rent for ${formatDateRange(res.periodStart, res.periodEnd)}.`,
      });
      release();
      setOpen(false);
      router.refresh();
    } catch {
      setError("Network error while opening next cycle. Please try again.");
      release();
    }
  }

  return (
    <>
      <section className="rounded-xl border border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)]/60 p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
              {lastPaidCycleNumber
                ? `Cycle #${lastPaidCycleNumber} is paid in full`
                : "No open rent cycle"}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
              {lastPaidThroughDate ? (
                <>
                  {tenantName}&apos;s rent is covered through{" "}
                  <strong className="text-[var(--ink-primary)]">
                    {formatDisplayDate(lastPaidThroughDate)}
                  </strong>
                  .{" "}
                </>
              ) : null}
              Open Cycle #{nextCycleNumber} (
              {formatDateRange(suggestedNextStart, suggestedNextEnd)}) to renew
              this tenancy and record renewal rent.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setRentMajor(defaultRentMajor);
              setCustomEnd(suggestedNextEnd);
              setError(null);
              setOpen(true);
            }}
            className="shrink-0 self-start sm:self-center"
          >
            <ArrowsClockwise size={15} weight="bold" />
            <span>Renew / Open Cycle #{nextCycleNumber}</span>
          </Button>
        </div>
      </section>

      <ResponsiveSheet
        open={open}
        onClose={() => {
          if (!isBusy) setOpen(false);
        }}
        title={`Open Cycle #${nextCycleNumber} for ${tenantName}`}
        description={`Opens the next billing cycle starting ${formatDisplayDate(suggestedNextStart)} so you can log renewal rent and issue a receipt.`}
        desktopVariant="modal"
        size="sm"
        dismissible={!isBusy}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <fieldset disabled={isBusy} className="space-y-4">
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3.5 py-2.5 text-xs">
              <p className="text-[var(--ink-muted)]">Cycle start date</p>
              <p className="mt-0.5 font-semibold tabular-nums text-[var(--ink-primary)]">
                {formatDisplayDate(suggestedNextStart)}
              </p>
            </div>

            <div>
              <FieldLabel
                htmlFor="renew-cycle-end"
                required
                hint={
                  isFixedTerm
                    ? "Set the new fixed-term expiry date."
                    : "Pre-calculated from tenancy terms; adjust only if contracted differently."
                }
              >
                Cycle end date
              </FieldLabel>
              <Input
                id="renew-cycle-end"
                type="date"
                required
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="tabular-nums"
              />
            </div>

            <div>
              <FieldLabel
                htmlFor="renew-rent-major"
                required
                hint="Keep current rent or enter a revised renewal rent."
              >
                Renewal rent ({currency.trim()})
              </FieldLabel>
              <CurrencyInput
                id="renew-rent-major"
                currency={currency}
                required
                value={rentMajor}
                onChange={(e) => setRentMajor(e.target.value)}
              />
            </div>
          </fieldset>

          {error ? (
            <div className="flex items-start gap-2 rounded-lg border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--status-overdue-fg)]">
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
              {isBusy ? "Opening cycle..." : `Open Cycle #${nextCycleNumber}`}
            </Button>
          </div>
        </form>
      </ResponsiveSheet>
    </>
  );
}
