"use client";

import { CloudArrowUp } from "@phosphor-icons/react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { VaultUploader } from "./vault-uploader";

export function UploadDocumentSheetButton({
  properties,
  canReadAll = true,
}: {
  properties: Array<{ id: string; title: string }>;
  canReadAll?: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant="primary"
        size="md"
        onClick={() => setOpen(true)}
      >
        <CloudArrowUp size={16} weight="bold" />
        <span>Upload document</span>
      </Button>

      <ResponsiveSheet
        open={open}
        onClose={() => setOpen(false)}
        title="Upload to private vault"
        description={
          canReadAll
            ? "Store title deeds, tenancy agreements, notices, or receipts securely with audited access."
            : "Store payment receipts, expense invoices, and payout proofs securely with audited access."
        }
        desktopVariant="modal"
        size="md"
      >
        <VaultUploader properties={properties} canReadAll={canReadAll} />
      </ResponsiveSheet>
    </>
  );
}
