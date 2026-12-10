"use client";

import { PencilSimple } from "@phosphor-icons/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { PropertyForm, type PropertyFormInitial } from "./property-form";

export function EditPropertySheetButton({
  clients,
  initial,
}: {
  clients: Array<{ id: string; fullName: string }>;
  initial: PropertyFormInitial;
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
        title="Edit property details"
        description="Update address, landlord assignment, title document, survey plan, or notes."
        desktopVariant="drawer"
        size="lg"
      >
        <PropertyForm
          clients={clients}
          initial={initial}
          onSuccess={() => setOpen(false)}
        />
      </ResponsiveSheet>
    </>
  );
}
