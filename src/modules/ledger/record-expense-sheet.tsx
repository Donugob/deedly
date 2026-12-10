"use client";

import { Receipt } from "@phosphor-icons/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { LogExpenseForm } from "./log-expense-form";

export function RecordExpenseSheetButton({
  properties,
  defaultPropertyId,
  defaultCurrency,
  todayIso,
  defaultOpen = false,
}: {
  properties: Array<{ id: string; title: string; clientName: string }>;
  defaultPropertyId?: string;
  defaultCurrency: string;
  todayIso: string;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size="md"
        onClick={() => setOpen(true)}
      >
        <Receipt size={16} weight="regular" />
        <span>Record expense</span>
      </Button>

      <ResponsiveSheet
        open={open}
        onClose={() => setOpen(false)}
        title="Record property expense"
        description="Deduct a landlord-authorized repair or maintenance bill from landlord funds."
        desktopVariant="modal"
        size="lg"
      >
        <LogExpenseForm
          properties={properties}
          defaultPropertyId={defaultPropertyId}
          defaultCurrency={defaultCurrency}
          todayIso={todayIso}
        />
      </ResponsiveSheet>
    </>
  );
}
