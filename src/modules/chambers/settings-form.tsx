"use client";

import {
  CheckCircle,
  Image as ImageIcon,
  Trash,
  UploadSimple,
  WarningCircle,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input, Select, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useSubmitLock } from "@/lib/use-submit-lock";
import {
  removeChamberLogoAction,
  updateChamberSettingsAction,
  uploadChamberLogoAction,
} from "./actions";

async function resizeLogoToPngDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const maxW = 320;
  const maxH = 160;
  const scale = Math.min(1, maxW / bitmap.width, maxH / bitmap.height);
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Unable to process image in this browser.");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const pngUrl = canvas.toDataURL("image/png");
  // If PNG exceeds ~240KB base64 budget, fall back to compressed JPEG
  if (pngUrl.length > 310_000) {
    return canvas.toDataURL("image/jpeg", 0.86);
  }
  return pngUrl;
}

export function ChamberSettingsForm({
  chamber,
  readOnly,
}: {
  chamber: {
    name: string;
    rcNumber: string | null;
    email: string;
    phone: string | null;
    address: string | null;
    logoUrl: string | null;
    letterheadHeader: string | null;
    letterheadFooter: string | null;
    bankName: string | null;
    bankAccountNumber: string | null;
    bankAccountName: string | null;
    defaultCurrency: string;
    defaultCommissionBps: number;
  };
  readOnly: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [logoUrl, setLogoUrl] = useState<string | null>(chamber.logoUrl);
  const [logoBusy, setLogoBusy] = useState(false);
  const [previewName, setPreviewName] = useState(chamber.name);
  const [previewRc, setPreviewRc] = useState(chamber.rcNumber ?? "");
  const [previewEmail, setPreviewEmail] = useState(chamber.email);
  const [previewPhone, setPreviewPhone] = useState(chamber.phone ?? "");
  const [previewAddress, setPreviewAddress] = useState(chamber.address ?? "");
  const [previewHeader, setPreviewHeader] = useState(
    chamber.letterheadHeader ?? "",
  );
  const [previewFooter, setPreviewFooter] = useState(
    chamber.letterheadFooter ?? "",
  );
  const { isBusy, acquire, release } = useSubmitLock();

  async function handleLogoPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || readOnly || logoBusy) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      setError("Please select a PNG, JPEG, or WebP logo image.");
      return;
    }
    setError(null);
    setLogoBusy(true);
    try {
      const dataUrl = await resizeLogoToPngDataUrl(file);
      const res = await uploadChamberLogoAction(dataUrl);
      if (!res.ok) {
        setError(res.error);
        setLogoBusy(false);
        return;
      }
      setLogoUrl(dataUrl);
      toast({
        title: "Chamber logo updated",
        description: "Your crest will now appear on all PDF receipts, notices, and statements.",
      });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to upload logo.");
    } finally {
      setLogoBusy(false);
    }
  }

  async function handleRemoveLogo() {
    if (readOnly || logoBusy) return;
    setError(null);
    setLogoBusy(true);
    try {
      const res = await removeChamberLogoAction();
      if (!res.ok) {
        setError(res.error);
        setLogoBusy(false);
        return;
      }
      setLogoUrl(null);
      toast({ title: "Chamber logo removed", tone: "info" });
      router.refresh();
    } finally {
      setLogoBusy(false);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (readOnly || !acquire()) return;
    setError(null);
    setSavedNotice(false);

    const formData = new FormData(e.currentTarget);

    try {
      const res = await updateChamberSettingsAction(formData);

      if (!res.ok) {
        setError(res.error);
        release();
        return;
      }

      setSavedNotice(true);
      toast({
        title: "Chamber settings saved",
        description:
          "Updated letterhead, rent collection account, and default fee rules are now live.",
      });
      release();
    } catch {
      setError("Network error while saving settings. Please try again.");
      release();
    }
  }

  const disabled = readOnly || isBusy;

  return (
    <form
      onSubmit={handleSubmit}
      onChange={() => {
        if (savedNotice) setSavedNotice(false);
      }}
      className="space-y-6"
    >
      <div className={`space-y-6 transition-opacity ${isBusy ? "opacity-75" : ""}`}>
      {/* Group 1: Chamber Identity */}
      <fieldset disabled={disabled} className="min-w-0 space-y-4">
        <legend className="text-sm font-semibold text-[var(--ink-primary)]">
          Chamber identity
        </legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="name" required>
              Chamber name
            </FieldLabel>
            <Input
              id="name"
              name="name"
              required
              disabled={readOnly}
              defaultValue={chamber.name}
              onChange={(e) => setPreviewName(e.target.value)}
            />
          </div>
          <div>
            <FieldLabel htmlFor="rcNumber">CAC / BN number</FieldLabel>
            <Input
              id="rcNumber"
              name="rcNumber"
              disabled={readOnly}
              defaultValue={chamber.rcNumber ?? ""}
              onChange={(e) => setPreviewRc(e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="email" required>
              Official email
            </FieldLabel>
            <Input
              id="email"
              name="email"
              type="email"
              required
              disabled={readOnly}
              defaultValue={chamber.email}
              onChange={(e) => setPreviewEmail(e.target.value)}
            />
          </div>
          <div>
            <FieldLabel htmlFor="phone">Phone</FieldLabel>
            <Input
              id="phone"
              name="phone"
              disabled={readOnly}
              defaultValue={chamber.phone ?? ""}
              onChange={(e) => setPreviewPhone(e.target.value)}
            />
          </div>
        </div>

        <div>
          <FieldLabel htmlFor="address">Chamber office address</FieldLabel>
          <Textarea
            id="address"
            name="address"
            disabled={readOnly}
            defaultValue={chamber.address ?? ""}
            onChange={(e) => setPreviewAddress(e.target.value)}
          />
        </div>
      </fieldset>

      {/* Group 2: Fiduciary Defaults */}
      <fieldset
        disabled={disabled}
        className="min-w-0 space-y-4 border-t border-[var(--border-hairline)] pt-5"
      >
        <legend className="text-sm font-semibold text-[var(--ink-primary)]">
          Fiduciary defaults
        </legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="defaultCurrency">Default currency</FieldLabel>
            <Select
              id="defaultCurrency"
              name="defaultCurrency"
              disabled={readOnly}
              defaultValue={chamber.defaultCurrency.trim()}
            >
              <option value="NGN">NGN (Nigerian Naira)</option>
              <option value="USD">USD (US Dollar)</option>
              <option value="GBP">GBP (British Pound)</option>
              <option value="EUR">EUR (Euro)</option>
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="defaultCommissionPercent">
              Default management commission (%)
            </FieldLabel>
            <Input
              id="defaultCommissionPercent"
              name="defaultCommissionPercent"
              type="number"
              step="0.25"
              min="0"
              max="100"
              disabled={readOnly}
              className="tabular-nums"
              defaultValue={String(chamber.defaultCommissionBps / 100)}
            />
          </div>
        </div>
      </fieldset>

      {/* Group 3: Rent Collection Account (Client Trust Bank) */}
      <fieldset
        disabled={disabled}
        className="min-w-0 space-y-4 border-t border-[var(--border-hairline)] pt-5"
      >
        <legend className="text-sm font-semibold text-[var(--ink-primary)]">
          Rent collection account (Client trust bank)
        </legend>
        <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
          The bank account tenants transfer rent into. Printed on rent reminder
          emails for payment instructions — Deedly never connects to or debits
          your bank.
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <FieldLabel htmlFor="bankName">Bank name</FieldLabel>
            <Input
              id="bankName"
              name="bankName"
              disabled={readOnly}
              defaultValue={chamber.bankName ?? ""}
            />
          </div>
          <div>
            <FieldLabel htmlFor="bankAccountNumber">
              Account number
            </FieldLabel>
            <Input
              id="bankAccountNumber"
              name="bankAccountNumber"
              disabled={readOnly}
              className="font-mono tabular-nums"
              defaultValue={chamber.bankAccountNumber ?? ""}
            />
          </div>
          <div>
            <FieldLabel htmlFor="bankAccountName">Account name</FieldLabel>
            <Input
              id="bankAccountName"
              name="bankAccountName"
              disabled={readOnly}
              defaultValue={chamber.bankAccountName ?? ""}
            />
          </div>
        </div>
      </fieldset>

      {/* Group 4: PDF Letterhead Branding & Crest */}
      <fieldset
        disabled={disabled}
        className="min-w-0 space-y-4 border-t border-[var(--border-hairline)] pt-5"
      >
        <legend className="text-sm font-semibold text-[var(--ink-primary)]">
          PDF letterhead branding &amp; logo
        </legend>

        <div className="flex flex-col gap-3.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-canvas)] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-white p-1.5">
              {logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logoUrl}
                  alt="Chamber letterhead logo"
                  width={48}
                  height={48}
                  decoding="async"
                  className="max-h-full max-w-full object-contain"
                />
              ) : (
                <ImageIcon
                  size={22}
                  weight="regular"
                  className="text-[var(--ink-muted)]"
                />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--ink-primary)]">
                Chamber crest / logo
              </p>
              <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                PNG, JPEG, or WebP. Automatically sized for crisp PDF receipts,
                notices, and statements.
              </p>
            </div>
          </div>

          {!readOnly ? (
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleLogoPick}
                className="hidden"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={logoBusy}
                onClick={() => logoInputRef.current?.click()}
              >
                <UploadSimple size={14} weight="regular" />
                <span>{logoUrl ? "Replace logo" : "Upload logo"}</span>
              </Button>
              {logoUrl ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={logoBusy}
                  onClick={handleRemoveLogo}
                >
                  <Trash size={14} weight="regular" />
                  <span>Remove</span>
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>

        <div>
          <FieldLabel htmlFor="letterheadHeader">
            Receipt, notice &amp; statement descriptor
          </FieldLabel>
          <Input
            id="letterheadHeader"
            name="letterheadHeader"
            disabled={readOnly}
            defaultValue={chamber.letterheadHeader ?? ""}
            onChange={(e) => setPreviewHeader(e.target.value)}
            placeholder="Barristers, Solicitors & Property Trustees"
          />
        </div>

        <div>
          <FieldLabel htmlFor="letterheadFooter">Letterhead footer</FieldLabel>
          <Input
            id="letterheadFooter"
            name="letterheadFooter"
            disabled={readOnly}
            defaultValue={chamber.letterheadFooter ?? ""}
            onChange={(e) => setPreviewFooter(e.target.value)}
            placeholder="Optional disclaimer or chamber tagline"
          />
        </div>

        {/* Live PDF Letterhead Preview */}
        <div className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-white p-4 shadow-xs sm:p-5">
          <p className="mb-3 text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
            Live PDF letterhead preview
          </p>
          <div className="flex flex-col items-start gap-2.5 border-b-2 border-[#113A2F] pb-3 sm:flex-row sm:items-center sm:gap-3.5">
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logoUrl}
                alt=""
                width={48}
                height={48}
                decoding="async"
                className="h-12 w-12 shrink-0 object-contain"
              />
            ) : null}
            <div className="w-full min-w-0">
              <p className="break-words font-display text-base leading-snug font-bold text-[#113A2F]">
                {previewName || "Your Chamber Name"}
              </p>
              {previewHeader ? (
                <p className="mt-0.5 break-words text-xs leading-snug text-slate-600">
                  {previewHeader}
                </p>
              ) : null}
              <p className="mt-1 break-words text-[11px] leading-relaxed text-slate-500">
                {[
                  previewAddress,
                  previewPhone,
                  previewEmail,
                  previewRc ? `RC/BN: ${previewRc}` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
          </div>
          <div className="mt-1 h-0.5 bg-[#9A7228]" />
          {previewFooter ? (
            <p className="mt-4 break-words border-t border-slate-200 pt-2 text-[10px] leading-relaxed text-slate-500">
              {previewFooter}
            </p>
          ) : null}
        </div>
      </fieldset>
      </div>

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

      {!readOnly ? (
        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[var(--border-hairline)] pt-4">
          <AnimatePresence>
            {savedNotice ? (
              <motion.span
                initial={{ opacity: 0, x: 4 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--status-active-fg)]"
              >
                <CheckCircle size={15} weight="fill" />
                Saved just now
              </motion.span>
            ) : null}
          </AnimatePresence>
          <Button type="submit" loading={isBusy}>
            {isBusy ? "Saving..." : "Save chamber settings"}
          </Button>
        </div>
      ) : null}
    </form>
  );
}
