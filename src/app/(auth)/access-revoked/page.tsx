import { ShieldWarning } from "@phosphor-icons/react/dist/ssr";
import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { chamberMemberships, chambers } from "@/db/schema";
import { getChamberContext, requireSession } from "@/lib/session";
import { RevokedAccessActions } from "./revoked-actions";

export const dynamic = "force-dynamic";

export default async function AccessRevokedPage() {
  const session = await requireSession();

  // If the user has any active chamber, send them straight to the dashboard
  const activeCtx = await getChamberContext();
  if (activeCtx) {
    redirect("/dashboard");
  }

  const revokedRows = await db
    .select({ chamberName: chambers.name })
    .from(chamberMemberships)
    .innerJoin(chambers, eq(chamberMemberships.chamberId, chambers.id))
    .where(
      and(
        eq(chamberMemberships.userId, session.user.id),
        eq(chamberMemberships.isActive, false),
      ),
    );

  const chamberList = revokedRows.map((r) => r.chamberName);

  return (
    <div>
      <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] text-[var(--status-overdue-fg)]">
        <ShieldWarning size={22} weight="fill" />
      </div>

      <h1 className="font-display text-2xl font-semibold tracking-[-0.015em] text-[var(--ink-primary)]">
        Chamber access revoked
      </h1>

      <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
        {chamberList.length > 0 ? (
          <>
            Your access to{" "}
            <strong className="text-[var(--ink-primary)]">
              {chamberList.join(", ")}
            </strong>{" "}
            has been deactivated by a chamber Principal.
          </>
        ) : (
          "Your chamber membership has been deactivated by an administrator."
        )}
      </p>

      <p className="mt-3 text-xs leading-relaxed text-[var(--ink-muted)]">
        If you believe this was done in error, ask your chamber Principal to
        reactivate your account under Settings &rarr; Team &amp; roles.
      </p>

      <RevokedAccessActions />
    </div>
  );
}
