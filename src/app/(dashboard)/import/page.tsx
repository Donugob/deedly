import { SettingsNav } from "@/components/layout/settings-nav";
import { AccessDenied } from "@/components/ui/access-denied";
import {
  canAccessAuditLogs,
  canAccessImport,
  canManageChamber,
  canManageTeam,
} from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { CsvImportWizard } from "@/modules/import/import-wizard";

export default async function ImportPortfolioPage() {
  const ctx = await requireChamberContext();
  if (!canAccessImport(ctx.permissions)) {
    return (
      <AccessDenied
        role={ctx.role}
        section="Spreadsheet import"
        description="Bulk portfolio imports require permission to add both properties and tenant leases."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <SettingsNav
          active="import"
          canManageChamber={canManageChamber(ctx.permissions)}
          canManageTeam={canManageTeam(ctx.permissions)}
          canImport={true}
          canReadAudit={canAccessAuditLogs(ctx.permissions)}
        />
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[28px]">
            Import portfolio spreadsheet
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Bring in your chamber&apos;s existing landlords, properties, units,
            and active tenants from Excel or Google Sheets in minutes.
          </p>
        </div>
      </div>

      <CsvImportWizard />
    </div>
  );
}
