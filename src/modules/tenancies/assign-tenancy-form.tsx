"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input, Select } from "@/components/ui/input";
import {
  getDefaultStatutoryNoticeRule,
  todayIsoUtc,
  type TenancyType,
} from "@/lib/dates";
import { assignTenancyAction } from "./actions";

export interface VacantUnitOption {
  id: string;
  unitLabel: string;
  propertyTitle: string;
  propertyState: string;
  currency: string;
  targetAnnualRentMajor: string;
}

export function AssignTenancyForm({
  vacantUnits,
  defaultUnitId,
}: {
  vacantUnits: VacantUnitOption[];
  defaultUnitId?: string;
}) {
  const router = useRouter();
  const initialUnit =
    vacantUnits.find((u) => u.id === defaultUnitId) ?? vacantUnits[0];
  const [selectedUnitId, setSelectedUnitId] = useState(initialUnit?.id ?? "");
  const [tenancyType, setTenancyType] = useState<TenancyType>("YEARLY");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const selectedUnit =
    vacantUnits.find((u) => u.id === selectedUnitId) ?? initialUnit;
  const noticePreview = getDefaultStatutoryNoticeRule(
    tenancyType,
    selectedUnit?.propertyState ?? "Lagos",
  );

  async function handleSubmit(formData: FormData) {
    setError(null);
    setSaving(true);
    const res = await assignTenancyAction(formData);
    setSaving(false);

    if (!res.ok) {
      setError(res.error);
      return;
    }

    if (res.data?.tenancyId) {
      router.push(`/tenancies/${res.data.tenancyId}`);
    } else {
      router.push("/tenancies");
    }
  }

  return (
    <form action={handleSubmit} className="space-y-6">
      <div className="space-y-4">
        <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
          Unit and lease terms
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="unitId" required>
              Vacant unit
            </FieldLabel>
            <Select
              id="unitId"
              name="unitId"
              required
              value={selectedUnitId}
              onChange={(e) => setSelectedUnitId(e.target.value)}
            >
              {vacantUnits.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.propertyTitle} — {u.unitLabel} ({u.propertyState})
                </option>
              ))}
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="tenancyType" required>
              Tenancy nature
            </FieldLabel>
            <Select
              id="tenancyType"
              name="tenancyType"
              value={tenancyType}
              onChange={(e) => setTenancyType(e.target.value as TenancyType)}
            >
              <option value="YEARLY">Yearly tenancy</option>
              <option value="HALF_YEARLY">Half-yearly tenancy</option>
              <option value="QUARTERLY">Quarterly tenancy</option>
              <option value="MONTHLY">Monthly tenancy</option>
              <option value="WEEKLY">Weekly tenancy</option>
              <option value="FIXED_TERM">Fixed-term lease</option>
            </Select>
          </div>
        </div>

        <p className="rounded border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2 text-xs text-[var(--ink-secondary)]">
          Statutory notice default ({selectedUnit?.propertyState ?? "Lagos"}):{" "}
          {noticePreview.requiresNoticeToQuit
            ? `${noticePreview.noticePeriodValue} ${noticePreview.noticePeriodUnit?.toLowerCase()} Notice to Quit${noticePreview.anniversaryRuleApplies ? " (anniversary-eve rule applies)" : ""}`
            : "Fixed-term expires by effluxion of time (no Notice to Quit required; 7-Day Notice of Owner's Intention applies)."}
        </p>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <FieldLabel htmlFor="agreedRent" required>
              Agreed rent ({selectedUnit?.currency ?? "NGN"})
            </FieldLabel>
            <Input
              id="agreedRent"
              name="agreedRent"
              required
              className="tabular-nums"
              defaultValue={selectedUnit?.targetAnnualRentMajor ?? ""}
              placeholder="3500000"
            />
          </div>
          <div>
            <FieldLabel htmlFor="startDate" required>
              Lease start date
            </FieldLabel>
            <Input
              id="startDate"
              name="startDate"
              type="date"
              required
              className="tabular-nums"
              defaultValue={todayIsoUtc()}
            />
          </div>
          {tenancyType === "FIXED_TERM" ? (
            <div>
              <FieldLabel htmlFor="customEndDate" required>
                Fixed-term expiration date
              </FieldLabel>
              <Input
                id="customEndDate"
                name="customEndDate"
                type="date"
                required
                className="tabular-nums"
              />
            </div>
          ) : (
            <div>
              <FieldLabel htmlFor="nextRentReviewDate">
                Next rent review date (optional)
              </FieldLabel>
              <Input
                id="nextRentReviewDate"
                name="nextRentReviewDate"
                type="date"
                className="tabular-nums"
              />
            </div>
          )}
        </div>
      </div>

      <div className="space-y-4 border-t border-[var(--border-hairline)] pt-5">
        <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
          Tenant and guarantor details
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="tenantFullName" required>
              Tenant full name
            </FieldLabel>
            <Input
              id="tenantFullName"
              name="tenantFullName"
              required
              placeholder="Mr. Tunde Balogun"
            />
          </div>
          <div>
            <FieldLabel htmlFor="tenantPhone" required>
              Phone number
            </FieldLabel>
            <Input
              id="tenantPhone"
              name="tenantPhone"
              required
              placeholder="+234 803 000 0000"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <FieldLabel htmlFor="tenantWhatsapp">WhatsApp number</FieldLabel>
            <Input
              id="tenantWhatsapp"
              name="tenantWhatsapp"
              placeholder="Defaults to primary phone"
            />
          </div>
          <div>
            <FieldLabel htmlFor="tenantEmail">Email</FieldLabel>
            <Input
              id="tenantEmail"
              name="tenantEmail"
              type="email"
              placeholder="tenant@example.ng"
            />
          </div>
          <div>
            <FieldLabel htmlFor="occupationOrBusiness">
              Occupation / business
            </FieldLabel>
            <Input
              id="occupationOrBusiness"
              name="occupationOrBusiness"
              placeholder="Chartered Accountant"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="guarantorName">Guarantor name</FieldLabel>
            <Input id="guarantorName" name="guarantorName" placeholder="Optional" />
          </div>
          <div>
            <FieldLabel htmlFor="guarantorPhone">Guarantor phone</FieldLabel>
            <Input id="guarantorPhone" name="guarantorPhone" placeholder="Optional" />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="idType">ID type (NDPA protected)</FieldLabel>
            <Select id="idType" name="idType" defaultValue="">
              <option value="">Not recorded</option>
              <option value="NIN">NIN</option>
              <option value="INTL_PASSPORT">International Passport</option>
              <option value="DRIVERS_LICENSE">Driver&apos;s License</option>
              <option value="VOTERS_CARD">Voter&apos;s Card</option>
            </Select>
          </div>
          <div>
            <FieldLabel htmlFor="idNumber">ID number</FieldLabel>
            <Input
              id="idNumber"
              name="idNumber"
              placeholder="Masked in standard views"
            />
          </div>
        </div>
      </div>

      <div className="space-y-4 border-t border-[var(--border-hairline)] pt-5">
        <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
          Optional initial letting charges (bucket-isolated)
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="cautionDeposit">
              Caution deposit (held in tenant trust)
            </FieldLabel>
            <Input
              id="cautionDeposit"
              name="cautionDeposit"
              className="tabular-nums"
              placeholder="e.g. 300000"
            />
            <label className="mt-1.5 flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
              <input type="checkbox" name="cautionDepositCollected" />
              <span>Record caution deposit as collected now</span>
            </label>
          </div>
          <div>
            <FieldLabel htmlFor="serviceCharge">
              Service charge (separate facility pool)
            </FieldLabel>
            <Input
              id="serviceCharge"
              name="serviceCharge"
              className="tabular-nums"
              placeholder="e.g. 500000"
            />
            <label className="mt-1.5 flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
              <input type="checkbox" name="serviceChargeCollected" />
              <span>Record service charge as collected now</span>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="agencyFee">
              Initial agency fee (chamber revenue)
            </FieldLabel>
            <Input
              id="agencyFee"
              name="agencyFee"
              className="tabular-nums"
              placeholder="Optional"
            />
          </div>
          <div>
            <FieldLabel htmlFor="legalFee">
              Initial legal / agreement fee (chamber revenue)
            </FieldLabel>
            <Input
              id="legalFee"
              name="legalFee"
              className="tabular-nums"
              placeholder="Optional"
            />
          </div>
        </div>
      </div>

      {error ? (
        <p className="rounded bg-[var(--status-overdue-bg)] px-3 py-2 text-xs text-[var(--status-overdue-fg)]">
          {error}
        </p>
      ) : null}

      <div className="flex items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-4">
        <Button type="button" variant="secondary" onClick={() => router.back()}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Assigning..." : "Assign tenant and open cycle"}
        </Button>
      </div>
    </form>
  );
}
