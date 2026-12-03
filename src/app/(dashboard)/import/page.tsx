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
        <h1 className="text-xl font-semibold tracking-tight text-[var(--ink-primary)]">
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
