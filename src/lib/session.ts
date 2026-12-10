import { and, eq, isNull } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/db";
import { chamberMemberships, chambers, users } from "@/db/schema";
import { auth } from "./auth";
import {
  resolveRolePermissions,
  type ChamberRole,
  type Permission,
} from "./rbac";

export const ACTIVE_CHAMBER_COOKIE = "deedly_active_chamber";

export const getSession = cache(async () => {
  const hdrs = await headers();
  return auth.api.getSession({ headers: hdrs });
});

export async function requireSession() {
  const session = await getSession();
  if (!session?.user) {
    redirect("/sign-in");
  }
  return session;
}

export interface ChamberContext {
  user: {
    id: string;
    email: string;
    name: string;
    emailVerified: boolean;
    onboardingTourCompleted: boolean;
  };
  chamber: typeof chambers.$inferSelect;
  membership: typeof chamberMemberships.$inferSelect;
  role: ChamberRole;
  permissions: Permission[];
  can: (permission: Permission) => boolean;
  memberships: Array<{
    chamberId: string;
    chamberName: string;
    role: ChamberRole;
  }>;
}

export const getChamberContext = cache(
  async (): Promise<ChamberContext | null> => {
    const session = await getSession();
    if (!session?.user || !session.user.emailVerified) return null;

    const [rows, [userMeta]] = await Promise.all([
      db
        .select({
          membership: chamberMemberships,
          chamber: {
            id: chambers.id,
            name: chambers.name,
            slug: chambers.slug,
            rcNumber: chambers.rcNumber,
            email: chambers.email,
            phone: chambers.phone,
            address: chambers.address,
            bankName: chambers.bankName,
            bankAccountNumber: chambers.bankAccountNumber,
            bankAccountName: chambers.bankAccountName,
            timezone: chambers.timezone,
            defaultCurrency: chambers.defaultCurrency,
            defaultCommissionBps: chambers.defaultCommissionBps,
            rolePermissions: chambers.rolePermissions,
            archivedAt: chambers.archivedAt,
            createdAt: chambers.createdAt,
            updatedAt: chambers.updatedAt,
          },
        })
        .from(chamberMemberships)
        .innerJoin(chambers, eq(chamberMemberships.chamberId, chambers.id))
        .where(
          and(
            eq(chamberMemberships.userId, session.user.id),
            eq(chamberMemberships.isActive, true),
            isNull(chambers.archivedAt),
          ),
        ),
      db
        .select({
          isActive: users.isActive,
          onboardingTourCompletedAt: users.onboardingTourCompletedAt,
        })
        .from(users)
        .where(eq(users.id, session.user.id))
        .limit(1),
    ]);

    if (!userMeta || !userMeta.isActive) return null;
    if (rows.length === 0) return null;

    const cookieStore = await cookies();
    const preferredChamberId = cookieStore.get(ACTIVE_CHAMBER_COOKIE)?.value;
    const active =
      rows.find((r) => r.chamber.id === preferredChamberId) ?? rows[0];

    const role = active.membership.role as ChamberRole;
    const permSet = resolveRolePermissions(role, active.chamber.rolePermissions);

    // Omit heavy Base64 logoUrl & letterhead strings from per-request context
    // to prevent draining Supabase egress; fetch on demand via getChamberWithBranding().
    const slimChamber: typeof chambers.$inferSelect = {
      ...active.chamber,
      logoUrl: null,
      letterheadHeader: null,
      letterheadFooter: null,
    };

    return {
      user: {
        id: session.user.id,
        email: session.user.email,
        name: session.user.name,
        emailVerified: Boolean(session.user.emailVerified),
        onboardingTourCompleted: Boolean(userMeta?.onboardingTourCompletedAt),
      },
      chamber: slimChamber,
      membership: active.membership,
      role,
      permissions: Array.from(permSet),
      can: (permission: Permission) => permSet.has(permission),
      memberships: rows.map((r) => ({
        chamberId: r.chamber.id,
        chamberName: r.chamber.name,
        role: r.membership.role as ChamberRole,
      })),
    };
  },
);

export async function requireChamberContext(): Promise<ChamberContext> {
  const session = await requireSession();
  if (!session.user.emailVerified) {
    redirect(`/verify-email?email=${encodeURIComponent(session.user.email)}`);
  }
  const ctx = await getChamberContext();
  if (!ctx) {
    const [revoked] = await db
      .select({ id: chamberMemberships.id })
      .from(chamberMemberships)
      .where(
        and(
          eq(chamberMemberships.userId, session.user.id),
          eq(chamberMemberships.isActive, false),
        ),
      )
      .limit(1);

    if (revoked) {
      redirect("/access-revoked");
    }
    redirect("/onboarding");
  }
  // Ensure session user matches context
  if (ctx.user.id !== session.user.id) {
    redirect("/sign-in");
  }
  return ctx;
}

/**
 * Fetches heavy letterhead/logo fields on demand for PDF generation and
 * Chamber Settings so normal dashboard navigations never pull ~333 KB Base64 logos.
 */
export async function getChamberWithBranding(
  chamber: typeof chambers.$inferSelect,
): Promise<typeof chambers.$inferSelect> {
  const [branding] = await db
    .select({
      logoUrl: chambers.logoUrl,
      letterheadHeader: chambers.letterheadHeader,
      letterheadFooter: chambers.letterheadFooter,
    })
    .from(chambers)
    .where(eq(chambers.id, chamber.id))
    .limit(1);

  return {
    ...chamber,
    logoUrl: branding?.logoUrl ?? null,
    letterheadHeader: branding?.letterheadHeader ?? null,
    letterheadFooter: branding?.letterheadFooter ?? null,
  };
}
