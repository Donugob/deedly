import Link from "next/link";

export type SettingsTab = "profile" | "account" | "team" | "import" | "audit";

export function SettingsNav({
  active,
  canManageChamber = false,
  canManageTeam = false,
  canImport = false,
  canReadAudit = false,
}: {
  active: SettingsTab;
  canManageChamber?: boolean;
  canManageTeam?: boolean;
  canImport?: boolean;
  canReadAudit?: boolean;
}) {
  const items: Array<{ key: SettingsTab; href: string; label: string }> = [
    ...(canManageChamber
      ? [
          {
            key: "profile" as const,
            href: "/settings",
            label: "Chamber profile",
          },
        ]
      : []),
    { key: "account", href: "/settings/account", label: "My account" },
    ...(canManageTeam
      ? [
          {
            key: "team" as const,
            href: "/settings/team",
            label: "Team & roles",
          },
        ]
      : []),
    ...(canImport
      ? [
          {
            key: "import" as const,
            href: "/import",
            label: "Import spreadsheet",
          },
        ]
      : []),
    ...(canReadAudit
      ? [
          {
            key: "audit" as const,
            href: "/settings/audit-logs",
            label: "Activity history",
          },
        ]
      : []),
  ];

  return (
    <nav
      aria-label="Chamber settings"
      className="no-scrollbar -mx-4 flex items-center gap-6 overflow-x-auto border-b border-[var(--border-hairline)] px-4 sm:mx-0 sm:px-0"
    >
      {items.map((item) => {
        const isCurrent = item.key === active;
        return (
          <Link
            key={item.key}
            href={item.href}
            aria-current={isCurrent ? "page" : undefined}
            className={`relative shrink-0 pb-3 text-sm font-medium transition-colors ${
              isCurrent
                ? "text-[var(--accent-chambers)]"
                : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            }`}
          >
            {item.label}
            {isCurrent ? (
              <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[var(--accent-chambers)]" />
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
