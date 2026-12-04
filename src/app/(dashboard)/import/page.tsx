import { assertPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { CsvImportWizard } from "@/modules/import/import-wizard";

export default async function ImportPortfolioPage() {
  const ctx = await requireChamberContext();
  assertPermission(ctx.role, "property:write");
  assertPermission(ctx.role, "tenancy:write");

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border-hairline)] pb-4">
        <h1 className="font-display text-2xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)] sm:text-[26px]">
          CSV portfolio importer
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
          Onboard your chamber&apos;s existing landlords, properties, units, and
          active tenancies from Excel or Google Sheets in under 30 minutes.
        </p>
      </div>

      <CsvImportWizard />
    </div>
  );
}
