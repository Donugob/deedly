import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { SettingsNav } from "@/components/layout/settings-nav";
import { db } from "@/db";
import { users } from "@/db/schema";
import { auth } from "@/lib/auth";
import {
  canAccessAuditLogs,
  canAccessImport,
  canManageChamber,
  canManageTeam,
} from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { AccountManager } from "@/modules/account/account-manager";

export default async function AccountSettingsPage() {
  const ctx = await requireChamberContext();

  const [[userRow], sessionData] = await Promise.all([
    db
      .select({
        fullName: users.fullName,
        email: users.email,
        emailVerified: users.emailVerified,
        scnNumber: users.scnNumber,
        twoFactorEnabled: users.twoFactorEnabled,
      })
      .from(users)
      .where(eq(users.id, ctx.user.id))
      .limit(1),
    auth.api.getSession({ headers: await headers() }),
  ]);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-4">
        <SettingsNav
          active="account"
          canManageChamber={canManageChamber(ctx.permissions)}
          canManageTeam={canManageTeam(ctx.permissions)}
          canImport={canAccessImport(ctx.permissions)}
          canReadAudit={canAccessAuditLogs(ctx.permissions)}
        />
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[var(--ink-primary)] sm:text-[28px]">
            My account &amp; security
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Manage your profile, password, authenticator two-factor security, and
            active devices.
          </p>
        </div>
      </div>

      <AccountManager
        user={{
          fullName: userRow?.fullName ?? ctx.user.name,
          email: userRow?.email ?? ctx.user.email,
          emailVerified: userRow?.emailVerified ?? ctx.user.emailVerified,
          scnNumber: userRow?.scnNumber ?? null,
          twoFactorEnabled: userRow?.twoFactorEnabled ?? false,
        }}
        currentSessionToken={sessionData?.session?.token ?? null}
      />
    </div>
  );
}
