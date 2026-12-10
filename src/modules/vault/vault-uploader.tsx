"use client";

import {
  CheckCircle,
  CloudArrowUp,
  FilePdf,
  LockKey,
  Plus,
  WarningCircle,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldLabel, Select } from "@/components/ui/input";
import { FIDUCIARY_EASE } from "@/components/ui/motion";
import { useToast } from "@/components/ui/toast";
import type { UploadAuthParams } from "@/lib/storage";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { confirmDocumentUploadAction } from "./actions";

const CATEGORY_OPTIONS = [
  { value: "TITLE_DEED", label: "Title deed / C of O" },
  { value: "POWER_OF_ATTORNEY", label: "Power of Attorney" },
  { value: "SURVEY_PLAN", label: "Survey plan" },
  { value: "TENANCY_AGREEMENT", label: "Executed tenancy agreement" },
  { value: "QUIT_NOTICE", label: "Notice to Quit (signed copy)" },
  { value: "SEVEN_DAY_NOTICE", label: "7-Day Notice of Owner's Intention" },
  { value: "PROOF_OF_SERVICE", label: "Proof / Affidavit of service" },
  { value: "LANDLORD_INSTRUCTION", label: "Landlord written instruction" },
  { value: "PAYMENT_RECEIPT", label: "Payment receipt / teller" },
  { value: "EXPENSE_INVOICE", label: "Property expense invoice" },
  { value: "REMITTANCE_STATEMENT", label: "Remittance statement / proof" },
  { value: "ID_CARD", label: "Tenant / Landlord ID (KYC)" },
  { value: "OTHER", label: "Other legal instrument" },
] as const;

const ALLOWED_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

async function computeSha256Hex(file: File): Promise<string | null> {
  if (!globalThis.crypto?.subtle) return null;
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

const FINANCIAL_CATEGORY_VALUES = new Set([
  "PAYMENT_RECEIPT",
  "EXPENSE_INVOICE",
  "REMITTANCE_STATEMENT",
]);

export function VaultUploader({
  properties,
  defaultPropertyId,
  defaultTenancyId,
  canReadAll = true,
}: {
  properties?: Array<{ id: string; title: string }>;
  defaultPropertyId?: string;
  defaultTenancyId?: string;
  canReadAll?: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const { isBusy: isPending, acquire, release } = useSubmitLock();
  const visibleCategoryOptions = canReadAll
    ? CATEGORY_OPTIONS
    : CATEGORY_OPTIONS.filter((opt) =>
        FINANCIAL_CATEGORY_VALUES.has(opt.value),
      );
  const [propertyId, setPropertyId] = useState(defaultPropertyId ?? "");
  const [category, setCategory] = useState<
    (typeof CATEGORY_OPTIONS)[number]["value"]
  >(
    !canReadAll
      ? "PAYMENT_RECEIPT"
      : defaultTenancyId
        ? "TENANCY_AGREEMENT"
        : "TITLE_DEED",
  );
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploadedDoc, setUploadedDoc] = useState<{
    fileName: string;
    categoryLabel: string;
  } | null>(null);

  function acceptFile(candidate: File | null) {
    setError(null);
    if (!candidate) return;
    if (!ALLOWED_TYPES.has(candidate.type)) {
      setError("Only PDF, JPEG, PNG, and WebP files are accepted.");
      return;
    }
    if (candidate.size > 25 * 1024 * 1024) {
      setError("File exceeds the 25 MB vault limit.");
      return;
    }
    setFile(candidate);
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);

    if (!file) {
      setError("Choose or drop a PDF or image file to upload.");
      return;
    }
    const targetPropertyId = defaultPropertyId || propertyId;
    if (!targetPropertyId && !defaultTenancyId) {
      setError("Select a property to link this document to.");
      return;
    }

    if (!acquire()) return;

    try {
      setStatusMsg("Authorizing private upload...");
      const authRes = await fetch("/api/vault/auth-params", {
        method: "POST",
      });
      if (!authRes.ok) {
        const body = (await authRes.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(body.error || "Unable to authorize vault upload.");
      }
      const auth = (await authRes.json()) as UploadAuthParams;

      const checksum = await computeSha256Hex(file);

      setStatusMsg("Uploading directly to private vault...");
      const uploadForm = new FormData();
      uploadForm.append("file", file);
      uploadForm.append("fileName", file.name);
      uploadForm.append("publicKey", auth.publicKey);
      uploadForm.append("signature", auth.signature);
      uploadForm.append("expire", String(auth.expire));
      uploadForm.append("token", auth.token);
      uploadForm.append("folder", auth.folder);
      uploadForm.append("isPrivateFile", "true");
      uploadForm.append("useUniqueFileName", "true");

      const ikRes = await fetch(auth.uploadUrl, {
        method: "POST",
        body: uploadForm,
      });
      if (!ikRes.ok) {
        const text = await ikRes.text();
        throw new Error(`Private upload failed: ${text.slice(0, 160)}`);
      }
      const uploaded = (await ikRes.json()) as {
        fileId: string;
        filePath: string;
        name: string;
        size: number;
      };

      setStatusMsg("Recording vault metadata & audit trail...");
      const confirm = await confirmDocumentUploadAction({
        documentCategory: category,
        fileName: file.name,
        storageKey: uploaded.filePath,
        storageFileId: uploaded.fileId,
        sha256Checksum: checksum,
        mimeType: file.type,
        fileSizeBytes: uploaded.size || file.size,
        propertyId: targetPropertyId || null,
        tenancyId: defaultTenancyId || null,
      });

      if (!confirm.ok) {
        throw new Error(confirm.error);
      }

      const uploadedName = file.name;
      const categoryLabel =
        CATEGORY_OPTIONS.find((opt) => opt.value === category)?.label ??
        category;
      setFile(null);
      setStatusMsg(null);
      setUploadedDoc({ fileName: uploadedName, categoryLabel });
      toast({
        title: "Document vaulted privately",
        description: `${uploadedName} is encrypted and protected with 90-second signed access.`,
      });
      release();
      router.refresh();
    } catch (err) {
      setStatusMsg(null);
      setError(err instanceof Error ? err.message : "Upload failed.");
      release();
    }
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      {uploadedDoc ? (
        <motion.div
          key="vault-uploaded"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2, ease: FIDUCIARY_EASE }}
          className="rounded-xl border border-[var(--status-active-border)] bg-[var(--status-active-bg)] p-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <CheckCircle
                size={19}
                weight="fill"
                className="mt-0.5 shrink-0 text-[var(--status-active-fg)]"
              />
              <div>
                <p className="text-sm font-semibold text-[var(--status-active-fg)]">
                  Document vaulted privately
                </p>
                <p className="mt-0.5 text-xs font-medium text-[var(--ink-primary)]">
                  {uploadedDoc.fileName} · {uploadedDoc.categoryLabel}
                </p>
                <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                  Stored privately in your chamber vault — only authorized staff
                  can view or download it.
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setUploadedDoc(null)}
            >
              <Plus size={14} weight="bold" />
              Upload another document
            </Button>
          </div>
        </motion.div>
      ) : (
        <motion.form
          key="vault-form"
          onSubmit={handleUpload}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2, ease: FIDUCIARY_EASE }}
          className="space-y-4"
        >
      <AnimatePresence>
        {error ? (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="flex items-start gap-2 rounded-lg border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--status-overdue-fg)]"
          >
            <WarningCircle size={15} weight="fill" className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <fieldset
        disabled={isPending}
        className={`space-y-4 transition-opacity ${isPending ? "opacity-75" : ""}`}
      >
      <div className="grid gap-4 sm:grid-cols-2">
        {!defaultPropertyId && properties ? (
          <div>
            <FieldLabel htmlFor="vault-property" required>
              Linked property
            </FieldLabel>
            <Select
              id="vault-property"
              value={propertyId}
              onChange={(e) => setPropertyId(e.target.value)}
              required
            >
              <option value="">Select property...</option>
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </Select>
          </div>
        ) : null}

        <div>
          <FieldLabel htmlFor="vault-category" required>
            Document category
          </FieldLabel>
          <Select
            id="vault-category"
            value={category}
            onChange={(e) =>
              setCategory(
                e.target.value as (typeof CATEGORY_OPTIONS)[number]["value"],
              )
            }
          >
            {visibleCategoryOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {/* Tactile Drag-and-Drop Zone */}
      <label
        htmlFor="vault-file"
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          acceptFile(e.dataTransfer.files?.[0] ?? null);
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors ${
          dragging
            ? "border-[var(--accent-chambers)] bg-[var(--accent-chambers-soft)]"
            : file
              ? "border-[var(--status-active-border)] bg-[var(--status-active-bg)]/50"
              : "border-[var(--border-strong)] bg-[var(--surface-canvas)] hover:border-[var(--accent-chambers)]/60"
        }`}
      >
        {file ? (
          <>
            <FilePdf
              size={24}
              weight="fill"
              className="text-[var(--accent-chambers)]"
            />
            <p className="mt-2 text-xs font-semibold text-[var(--ink-primary)]">
              {file.name}
            </p>
            <p className="mt-0.5 text-[11px] tabular-nums text-[var(--ink-secondary)]">
              {(file.size / (1024 * 1024)).toFixed(2)} MB · Click to replace
            </p>
          </>
        ) : (
          <>
            <CloudArrowUp
              size={24}
              weight="regular"
              className="text-[var(--accent-chambers)]"
            />
            <p className="mt-2 text-xs font-medium text-[var(--ink-primary)]">
              Drop a PDF or scanned image here, or click to browse
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
              Supports PDF, JPEG, PNG, WebP up to 25 MB
            </p>
          </>
        )}
        <input
          id="vault-file"
          type="file"
          accept=".pdf,image/jpeg,image/png,image/webp"
          onChange={(e) => acceptFile(e.target.files?.[0] ?? null)}
          className="sr-only"
        />
      </label>
      </fieldset>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
          <LockKey size={13} weight="regular" />
          {statusMsg ||
            "Stored privately and encrypted — every view is recorded in your chamber's activity history."}
        </p>
        <Button type="submit" loading={isPending} disabled={!file}>
          <CloudArrowUp size={16} weight="regular" />
          {isPending ? "Uploading..." : "Upload to private vault"}
        </Button>
      </div>
        </motion.form>
      )}
    </AnimatePresence>
  );
}
