"use client";

import {
  PencilSimple,
  SignOut,
  WarningCircle,
} from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  CurrencyInput,
  FieldLabel,
  Input,
  Select,
} from "@/components/ui/input";
import { ConfirmDialog } from "@/components/ui/motion";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { useToast } from "@/components/ui/toast";
import { formatDisplayDate, todayIsoUtc } from "@/lib/dates";
import { formatMinorUnits, parseMajorToMinor } from "@/lib/money";
import { useSubmitLock } from "@/lib/use-submit-lock";
import {
  terminateTenancyAction,
  updateTenantAndLeaseAction,
} from "./actions";

const ID_TYPE_LABELS: Record<string, string> = {
  NIN: "NIN",
  INTL_PASSPORT: "International Passport",
  DRIVERS_LICENSE: "Driver's License",
  VOTERS_CARD: "Voter's Card",
};

export function TenancyManagementPanel({
  tenancyId,
  currency,
  status,
  canWrite,
  unitLabel,
  propertyTitle,
  heldCautionDepositMinorStr,
  initial,
}: {
  tenancyId: string;
  currency: string;
  status: string;
  canWrite: boolean;
  unitLabel: string;
  propertyTitle: string;
  heldCautionDepositMinorStr?: string;
  initial: {
    tenantFullName: string;
    tenantPhone: string;
    tenantWhatsapp: string | null;
    tenantEmail: string | null;
    occupationOrBusiness: string | null;
    guarantorName: string | null;
    guarantorPhone: string | null;
    idType: string | null;
    idNumber: string | null;
    agreedRentMajor: string;
    nextRentReviewDate: string | null;
  };
}) {
  const router = useRouter();
  const { toast } = useToast();
  const { isBusy, acquire, release } = useSubmitLock();
  const [editOpen, setEditOpen] = useState(false);
  const [agreedRent, setAgreedRent] = useState(initial.agreedRentMajor);
  const [error, setError] = useState<string | null>(null);

  const [endDialogOpen, setEndDialogOpen] = useState(false);
  const [moveOutDate, setMoveOutDate] = useState(() => todayIsoUtc());
  const [endReason, setEndReason] = useState("");
  const [ending, setEnding] = useState(false);

  const isLive =
    status === "ACTIVE" ||
    status === "NOTICE_SERVED" ||
    status === "IN_LITIGATION";

  let rentDisplay = initial.agreedRentMajor;
  try {
    rentDisplay = formatMinorUnits(
      parseMajorToMinor(initial.agreedRentMajor),
      currency,
    );
  } catch {
    // fallback
  }

  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!canWrite || !acquire()) return;
    setError(null);

    const formData = new FormData(e.currentTarget);
    formData.set("agreedRent", agreedRent);

    try {
      const res = await updateTenantAndLeaseAction(tenancyId, formData);
      if (!res.ok) {
        setError(res.error);
        release();
        return;
      }
      toast({
        title: "Tenant & lease details saved",
        description: "Updated contact information and rent terms are now live.",
      });
      release();
      setEditOpen(false);
      router.refresh();
    } catch {
      setError("Network error while saving changes. Please try again.");
      release();
    }
  }

  async function handleEndTenancy() {
    if (ending) return;
    setError(null);
    setEnding(true);
    try {
      const res = await terminateTenancyAction(
        tenancyId,
        moveOutDate,
        endReason,
      );
      if (!res.ok) {
        setError(res.error);
        setEnding(false);
        return;
      }
      setEndDialogOpen(false);
      setEnding(false);
      toast({
        title: "Tenancy ended",
        description: `${unitLabel} at ${propertyTitle} is now marked Vacant and ready for a new tenant.`,
        tone: "info",
      });
      router.refresh();
    } catch {
      setError("Network error while ending tenancy. Please try again.");
      setEnding(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Clean Read-Only Tenant & Lease Dossier */}
      <section className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
              Tenant &amp; lease dossier
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
              Contact details, guarantor, KYC identification, and agreed rent
              terms.
            </p>
          </div>
          {canWrite ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setAgreedRent(initial.agreedRentMajor);
                setError(null);
                setEditOpen(true);
              }}
            >
              <PencilSimple size={14} weight="regular" />
              <span>Edit details</span>
            </Button>
          ) : null}
        </div>

        <dl className="grid grid-cols-1 divide-y divide-[var(--border-hairline)] sm:grid-cols-2 sm:divide-x">
          <div className="px-5 py-3.5">
            <dt className="text-xs text-[var(--ink-muted)]">Tenant full name</dt>
            <dd className="mt-1 text-sm font-medium text-[var(--ink-primary)]">
              {initial.tenantFullName}
            </dd>
          </div>
          <div className="px-5 py-3.5">
            <dt className="text-xs text-[var(--ink-muted)]">
              Primary phone / WhatsApp
            </dt>
            <dd className="mt-1 text-sm tabular-nums text-[var(--ink-primary)]">
              {initial.tenantPhone}
              {initial.tenantWhatsapp &&
              initial.tenantWhatsapp !== initial.tenantPhone
                ? ` (WhatsApp: ${initial.tenantWhatsapp})`
                : ""}
            </dd>
          </div>
          <div className="px-5 py-3.5">
            <dt className="text-xs text-[var(--ink-muted)]">Email address</dt>
            <dd className="mt-1 text-sm text-[var(--ink-primary)]">
              {initial.tenantEmail || "Not recorded"}
            </dd>
          </div>
          <div className="px-5 py-3.5">
            <dt className="text-xs text-[var(--ink-muted)]">
              Occupation / business
            </dt>
            <dd className="mt-1 text-sm text-[var(--ink-primary)]">
              {initial.occupationOrBusiness || "Not recorded"}
            </dd>
          </div>
          <div className="px-5 py-3.5">
            <dt className="text-xs text-[var(--ink-muted)]">Guarantor</dt>
            <dd className="mt-1 text-sm text-[var(--ink-primary)]">
              {initial.guarantorName
                ? `${initial.guarantorName}${initial.guarantorPhone ? ` (${initial.guarantorPhone})` : ""}`
                : "Not recorded"}
            </dd>
          </div>
          <div className="px-5 py-3.5">
            <dt className="text-xs text-[var(--ink-muted)]">ID verification</dt>
            <dd className="mt-1 text-sm tabular-nums text-[var(--ink-primary)]">
              {initial.idType
                ? `${ID_TYPE_LABELS[initial.idType] ?? initial.idType}${initial.idNumber ? `: ${initial.idNumber}` : ""}`
                : "Not recorded"}
            </dd>
          </div>
          <div className="px-5 py-3.5">
            <dt className="text-xs text-[var(--ink-muted)]">Agreed rent</dt>
            <dd className="mt-1 text-sm font-semibold tabular-nums text-[var(--accent-chambers)]">
              {rentDisplay}
            </dd>
          </div>
          <div className="px-5 py-3.5">
            <dt className="text-xs text-[var(--ink-muted)]">
              Next rent review date
            </dt>
            <dd className="mt-1 text-sm tabular-nums text-[var(--ink-primary)]">
              {initial.nextRentReviewDate
                ? formatDisplayDate(initial.nextRentReviewDate)
                : "Not scheduled"}
            </dd>
          </div>
        </dl>
      </section>

      {/* Edit Tenant & Lease Slide-Over Sheet (Desktop) / iOS Bottom Sheet (Mobile) */}
      <ResponsiveSheet
        open={editOpen}
        onClose={() => {
          if (!isBusy) setEditOpen(false);
        }}
        title="Edit tenant & lease details"
        description="Update contact info, guarantor, KYC details, or agreed rent."
        desktopVariant="drawer"
        size="lg"
        dismissible={!isBusy}
      >
        <form onSubmit={handleSave} className="space-y-5">
          <fieldset
            disabled={!canWrite || isBusy}
            className={`space-y-4 transition-opacity ${isBusy ? "opacity-75" : ""}`}
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="edit-tenant-name" required>
                  Tenant full name
                </FieldLabel>
                <Input
                  id="edit-tenant-name"
                  name="tenantFullName"
                  required
                  defaultValue={initial.tenantFullName}
                />
              </div>
              <div>
                <FieldLabel htmlFor="edit-tenant-phone" required>
                  Primary phone
                </FieldLabel>
                <Input
                  id="edit-tenant-phone"
                  name="tenantPhone"
                  required
                  defaultValue={initial.tenantPhone}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="edit-tenant-whatsapp">
                  WhatsApp number
                </FieldLabel>
                <Input
                  id="edit-tenant-whatsapp"
                  name="tenantWhatsapp"
                  defaultValue={initial.tenantWhatsapp ?? ""}
                  placeholder="Defaults to primary"
                />
              </div>
              <div>
                <FieldLabel htmlFor="edit-tenant-email">Email</FieldLabel>
                <Input
                  id="edit-tenant-email"
                  name="tenantEmail"
                  type="email"
                  defaultValue={initial.tenantEmail ?? ""}
                />
              </div>
            </div>

            <div>
              <FieldLabel htmlFor="edit-tenant-occ">
                Occupation / business
              </FieldLabel>
              <Input
                id="edit-tenant-occ"
                name="occupationOrBusiness"
                defaultValue={initial.occupationOrBusiness ?? ""}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 border-t border-[var(--border-hairline)] pt-4 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="edit-guarantor-name">
                  Guarantor name
                </FieldLabel>
                <Input
                  id="edit-guarantor-name"
                  name="guarantorName"
                  defaultValue={initial.guarantorName ?? ""}
                />
              </div>
              <div>
                <FieldLabel htmlFor="edit-guarantor-phone">
                  Guarantor phone
                </FieldLabel>
                <Input
                  id="edit-guarantor-phone"
                  name="guarantorPhone"
                  defaultValue={initial.guarantorPhone ?? ""}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="edit-id-type">ID document type</FieldLabel>
                <Select
                  id="edit-id-type"
                  name="idType"
                  defaultValue={initial.idType ?? ""}
                >
                  <option value="">Not recorded</option>
                  <option value="NIN">NIN</option>
                  <option value="INTL_PASSPORT">International Passport</option>
                  <option value="DRIVERS_LICENSE">Driver&apos;s License</option>
                  <option value="VOTERS_CARD">Voter&apos;s Card</option>
                </Select>
              </div>
              <div>
                <FieldLabel htmlFor="edit-id-number">ID number</FieldLabel>
                <Input
                  id="edit-id-number"
                  name="idNumber"
                  defaultValue={initial.idNumber ?? ""}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 border-t border-[var(--border-hairline)] pt-4 sm:grid-cols-2">
              <div>
                <FieldLabel
                  htmlFor="edit-agreed-rent"
                  required
                  hint="If the current cycle has no payments yet, its balance updates automatically."
                >
                  Agreed rent ({currency.trim()})
                </FieldLabel>
                <CurrencyInput
                  id="edit-agreed-rent"
                  currency={currency}
                  required
                  value={agreedRent}
                  onChange={(e) => setAgreedRent(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel htmlFor="edit-review-date">
                  Next rent review date (optional)
                </FieldLabel>
                <Input
                  id="edit-review-date"
                  name="nextRentReviewDate"
                  type="date"
                  className="tabular-nums"
                  defaultValue={initial.nextRentReviewDate ?? ""}
                />
              </div>
            </div>
          </fieldset>

          {error ? (
            <div className="flex items-start gap-2 rounded-lg border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--status-overdue-fg)]">
              <WarningCircle
                size={15}
                weight="fill"
                className="mt-0.5 shrink-0"
              />
              <span>{error}</span>
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
            <Button
              type="button"
              variant="secondary"
              disabled={isBusy}
              onClick={() => setEditOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={isBusy}>
              {isBusy ? "Saving..." : "Save changes"}
            </Button>
          </div>
        </form>
      </ResponsiveSheet>

      {/* End Tenancy / Move-Out Section */}
      {canWrite && isLive ? (
        <section className="rounded-xl border border-[var(--status-overdue-border)] bg-[var(--surface-ledger)] p-5">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h3 className="text-sm font-semibold text-[var(--status-overdue-fg)]">
                End tenancy / Record move-out
              </h3>
              <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                Mark this tenancy as ended when the tenant hands over keys.{" "}
                <strong>{unitLabel}</strong> becomes Vacant immediately while
                all past receipts and payment history remain permanently saved.
              </p>
            </div>
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => {
                setError(null);
                setEndDialogOpen(true);
              }}
              className="shrink-0 self-start sm:self-center"
            >
              <SignOut size={15} weight="regular" />
              End tenancy
            </Button>
          </div>

          <ConfirmDialog
            open={endDialogOpen}
            onClose={() => {
              if (!ending) setEndDialogOpen(false);
            }}
            title={`End tenancy for ${initial.tenantFullName}?`}
            description={`This marks the tenancy as Ended and immediately makes ${unitLabel} (${propertyTitle}) available to assign a new tenant. All receipts and ledger records are preserved permanently.`}
            confirmLabel="Confirm move-out"
            variant="danger"
            loading={ending}
            confirmDisabled={endReason.trim().length < 3}
            onConfirm={handleEndTenancy}
          >
            <div className="space-y-3">
              {heldCautionDepositMinorStr && BigInt(heldCautionDepositMinorStr) > 0n ? (
                <div className="rounded-lg border border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)] px-3 py-2.5 text-xs text-[var(--ink-primary)]">
                  <strong>
                    Caution deposit held:{" "}
                    {formatMinorUnits(BigInt(heldCautionDepositMinorStr), currency)}
                  </strong>{" "}
                  — remember to settle or refund this deposit from the Payments
                  tab after inspecting the unit.
                </div>
              ) : null}
              <div>
                <FieldLabel htmlFor="move-out-date" required>
                  Move-out / handover date
                </FieldLabel>
                <Input
                  id="move-out-date"
                  type="date"
                  value={moveOutDate}
                  onChange={(e) => setMoveOutDate(e.target.value)}
                  className="tabular-nums"
                />
              </div>
              <div>
                <FieldLabel htmlFor="end-tenancy-reason" required>
                  Reason
                </FieldLabel>
                <Input
                  id="end-tenancy-reason"
                  value={endReason}
                  onChange={(e) => setEndReason(e.target.value)}
                  placeholder="e.g., Lease expired and keys handed over"
                />
              </div>
            </div>
          </ConfirmDialog>
        </section>
      ) : null}
    </div>
  );
}
