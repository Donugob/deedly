"use client";

import { PencilSimple } from "@phosphor-icons/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { ClientForm } from "./client-form";

export function EditClientSheetButton({
  defaultCurrency,
  initial,
}: {
  defaultCurrency: string;
  initial: {
    id: string;
    clientType: string;
    fullName: string;
    email: string | null;
    phone: string;
    secondaryPhone: string | null;
    residentialAddress: string | null;
    preferredCurrency: string;
    bankName: string | null;
    accountNumber: string | null;
    accountName: string | null;
    customCommissionBps: number | null;
    notes: string | null;
  };
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => setOpen(true)}
      >
        <PencilSimple size={14} weight="regular" />
        <span>Edit</span>
      </Button>

      <ResponsiveSheet
        open={open}
        onClose={() => setOpen(false)}
        title="Edit landlord profile"
        description="Update contact details, custom commission rate, or payout bank account."
        desktopVariant="drawer"
        size="lg"
      >
        <ClientForm
          defaultCurrency={defaultCurrency}
          initial={initial}
          onSuccess={() => setOpen(false)}
        />
      </ResponsiveSheet>
    </>
  );
}
