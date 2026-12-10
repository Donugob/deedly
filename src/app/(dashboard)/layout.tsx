import type { Metadata } from "next";
import { cookies } from "next/headers";
import { AppShell } from "@/components/layout/app-shell";
import { getSupportUrl, isBachsConfigured } from "@/lib/env";
import { requireChamberContext } from "@/lib/session";

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await requireChamberContext();
  const cookieStore = await cookies();
  const initialSidebarCollapsed =
    cookieStore.get("deedly_sidebar_collapsed")?.value === "1";
  const supportUrl = getSupportUrl();
  const bachsEnabled = isBachsConfigured();

  return (
    <AppShell
      activeChamberId={ctx.chamber.id}
      chamberName={ctx.chamber.name}
      memberships={ctx.memberships}
      userId={ctx.user.id}
      userName={ctx.user.name}
      onboardingTourCompleted={ctx.user.onboardingTourCompleted}
      role={ctx.role}
      permissions={ctx.permissions}
      bachsEnabled={bachsEnabled}
      supportUrl={supportUrl}
      initialSidebarCollapsed={initialSidebarCollapsed}
    >
      {children}
    </AppShell>
  );
}
