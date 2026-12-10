"use client";

import {
  CheckCircle,
  DownloadSimple,
  FileCsv,
  UploadSimple,
  WarningCircle,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useState } from "react";
import { PendingLinkIndicator } from "@/components/layout/nav-feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { formatMinorUnits } from "@/lib/money";
import { useSubmitLock } from "@/lib/use-submit-lock";
import {
  commitPortfolioCsvAction,
  previewPortfolioCsvAction,
  type CommitImportResult,
} from "./actions";
import type { CsvImportPreview } from "./parser";

export function CsvImportWizard() {
  const { toast } = useToast();
  const { isBusy: isPending, acquire, release } = useSubmitLock();
  const [activeOp, setActiveOp] = useState<"preview" | "commit" | null>(null);
  const [csvText, setCsvText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [preview, setPreview] = useState<CsvImportPreview | null>(null);
  const [commitResult, setCommitResult] = useState<CommitImportResult | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setPreview(null);
    setCommitResult(null);
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      setCsvText(String(reader.result ?? ""));
    };
    reader.readAsText(file);
  }

  async function handlePreview() {
    if (!acquire()) return;
    setActiveOp("preview");
    setError(null);
    setCommitResult(null);
    try {
      const res = await previewPortfolioCsvAction(csvText);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setPreview(res.data);
    } catch {
      setError("Network error while validating CSV. Please try again.");
    } finally {
      setActiveOp(null);
      release();
    }
  }

  async function handleCommit() {
    if (!preview || preview.validRows.length === 0) return;
    if (!acquire()) return;
    setActiveOp("commit");
    setError(null);
    try {
      const res = await commitPortfolioCsvAction(preview.validRows);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setCommitResult(res.data);
      setPreview(null);
      toast({
        title: "Portfolio imported",
        description: `Created ${res.data.clientsCreated} client(s), ${res.data.propertiesCreated} propert(ies), and ${res.data.tenanciesCreated} tenanc(ies).`,
      });
    } catch {
      setError("Network error while importing portfolio. Please try again.");
    } finally {
      setActiveOp(null);
      release();
    }
  }

  return (
    <div className="space-y-6">
      {/* Step 1: Template & Upload */}
      <section className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
          <div>
            <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
              1. Prepare and upload portfolio CSV
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
              Each row represents one unit (vacant or occupied). Existing
              landlord clients and properties with matching names are reused
              automatically.
            </p>
          </div>
          <a
            href="/api/import/template"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)]"
          >
            <DownloadSimple size={14} weight="regular" />
            Download CSV template
          </a>
        </div>

        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-[var(--border-strong)] bg-[var(--surface-canvas)] px-4 py-2.5 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)]">
              <FileCsv size={18} weight="regular" className="text-[var(--accent-chambers)]" />
              <span>{fileName ? `Selected: ${fileName}` : "Choose .csv file"}</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
            <Button
              type="button"
              onClick={handlePreview}
              loading={isPending && activeOp === "preview"}
              disabled={isPending || !csvText.trim()}
            >
              <UploadSimple size={15} weight="regular" />
              {isPending && activeOp === "preview"
                ? "Validating..."
                : "Run dry-run validation"}
            </Button>
          </div>

          <div>
            <label
              htmlFor="csv-paste"
              className="block text-xs font-medium text-[var(--ink-secondary)]"
            >
              Or paste CSV contents directly
            </label>
            <textarea
              id="csv-paste"
              rows={5}
              value={csvText}
              onChange={(e) => {
                setCsvText(e.target.value);
                setPreview(null);
              }}
              placeholder="client_name,client_phone,client_email,property_title,property_address,property_city,property_state,property_type,unit_label,tenant_name,tenant_phone,tenancy_type,agreed_rent_major,currency,cycle_start,cycle_end"
              className="mt-1.5 w-full rounded-md border border-[var(--border-strong)] bg-[var(--surface-ledger)] p-3 font-mono text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent-chambers)] focus:outline-none"
            />
          </div>
        </div>
      </section>

      {error ? (
        <div className="rounded-md border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-4 py-3 text-xs font-medium text-[var(--status-overdue-fg)]">
          {error}
        </div>
      ) : null}

      {/* Step 2: Dry-run Preview */}
      {preview ? (
        <section className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-3.5">
            <div>
              <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
                2. Dry-run validation preview
              </h2>
              <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                {preview.summary.validRowCount} valid row(s) ready ·{" "}
                {preview.summary.uniqueClients} client(s) ·{" "}
                {preview.summary.uniqueProperties} propert(ies) ·{" "}
                {preview.summary.unitsCount} unit(s) ·{" "}
                {preview.summary.tenanciesCount} active tenanc(ies)
              </p>
            </div>
            <Button
              type="button"
              onClick={handleCommit}
              loading={isPending && activeOp === "commit"}
              disabled={isPending || preview.validRows.length === 0}
            >
              {isPending && activeOp === "commit"
                ? "Importing..."
                : `Import ${preview.validRows.length} valid row(s)`}
            </Button>
          </div>

          {preview.errors.length > 0 ? (
            <div className="border-b border-[var(--border-hairline)] bg-[var(--status-overdue-bg)] px-5 py-3">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--status-overdue-fg)]">
                <WarningCircle size={15} weight="fill" />
                {preview.errors.length} row(s) skipped due to validation errors:
              </p>
              <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-xs text-[var(--status-overdue-fg)]">
                {preview.errors.slice(0, 15).map((err) => (
                  <li key={`${err.rowNumber}-${err.message}`}>
                    Line {err.rowNumber}: {err.message}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {preview.validRows.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] font-medium text-[var(--ink-secondary)]">
                    <th className="px-4 py-2">Line</th>
                    <th className="px-4 py-2">Client</th>
                    <th className="px-4 py-2">Property &amp; unit</th>
                    <th className="px-4 py-2">Occupancy</th>
                    <th className="px-4 py-2 text-right">Rent</th>
                    <th className="px-4 py-2">Cycle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {preview.validRows.slice(0, 50).map((row) => (
                    <tr key={row.rowNumber}>
                      <td className="px-4 py-2 tabular-nums text-[var(--ink-muted)]">
                        {row.rowNumber}
                      </td>
                      <td className="px-4 py-2 font-medium text-[var(--ink-primary)]">
                        {row.clientName}
                      </td>
                      <td className="px-4 py-2">
                        {row.propertyTitle} — {row.unitLabel} ({row.propertyState})
                      </td>
                      <td className="px-4 py-2">
                        {row.tenancy ? (
                          <Badge tone="active">{row.tenancy.tenantName}</Badge>
                        ) : (
                          <Badge tone="neutral">Vacant</Badge>
                        )}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums">
                        {row.tenancy
                          ? formatMinorUnits(
                              row.tenancy.agreedRentMinor,
                              row.tenancy.currency,
                            )
                          : "—"}
                      </td>
                      <td className="px-4 py-2 tabular-nums text-[var(--ink-secondary)]">
                        {row.tenancy
                          ? `${row.tenancy.cycleStart} to ${row.tenancy.cycleEnd}`
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Step 3: Result */}
      {commitResult ? (
        <section className="rounded-md border border-[var(--status-active-border)] bg-[var(--status-active-bg)] p-5">
          <div className="flex items-start gap-2.5">
            <CheckCircle
              size={20}
              weight="fill"
              className="mt-0.5 text-[var(--status-active-fg)]"
            />
            <div className="space-y-2">
              <h2 className="text-sm font-semibold text-[var(--status-active-fg)]">
                Portfolio import completed
              </h2>
              <p className="text-xs text-[var(--ink-primary)]">
                Created {commitResult.clientsCreated} client(s),{" "}
                {commitResult.propertiesCreated} propert(ies),{" "}
                {commitResult.unitsCreated} unit(s), and{" "}
                {commitResult.tenanciesCreated} active tenanc(ies).
              </p>
              {commitResult.skippedUnits.length > 0 ? (
                <p className="text-xs text-[var(--ink-secondary)]">
                  Skipped already-occupied units:{" "}
                  {commitResult.skippedUnits.join(", ")}
                </p>
              ) : null}
              <div className="flex items-center gap-4 pt-1">
                <Link
                  href="/properties"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-chambers)] hover:underline"
                >
                  View properties
                  <PendingLinkIndicator />
                </Link>
                <Link
                  href="/tenancies"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-chambers)] hover:underline"
                >
                  View tenancies
                  <PendingLinkIndicator />
                </Link>
              </div>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
