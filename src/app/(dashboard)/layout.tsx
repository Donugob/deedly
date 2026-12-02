import { AppShell } from "@/components/layout/app-shell";
import { getSupportUrl } from "@/lib/env";
import { requireChamberContext } from "@/lib/session";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await requireChamberContext();
  const supportUrl = getSupportUrl();

  return (
    <AppShell
      chamberName={ctx.chamber.name}
      userName={ctx.user.name}
      role={ctx.role}
      supportUrl={supportUrl}
    >
      {children}
    </AppShell>
  );
}
