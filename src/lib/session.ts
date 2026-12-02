import { and, eq, isNull } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/db";
import { chamberMemberships, chambers } from "@/db/schema";
import { auth } from "./auth";
import type { ChamberRole } from "./rbac";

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
  };
  chamber: typeof chambers.$inferSelect;
  membership: typeof chamberMemberships.$inferSelect;
  role: ChamberRole;
  memberships: Array<{
    chamberId: string;
    chamberName: string;
    role: ChamberRole;
  }>;
}

export const getChamberContext = cache(async (): Promise<ChamberContext | null> => {
  const session = await getSession();
  if (!session?.user) return null;

  const rows = await db
    .select({
      membership: chamberMemberships,
      chamber: chambers,
    })
    .from(chamberMemberships)
    .innerJoin(chambers, eq(chamberMemberships.chamberId, chambers.id))
    .where(
      and(
        eq(chamberMemberships.userId, session.user.id),
        eq(chamberMemberships.isActive, true),
        isNull(chambers.archivedAt),
      ),
    );

  if (rows.length === 0) return null;

  const cookieStore = await cookies();
  const preferredChamberId = cookieStore.get(ACTIVE_CHAMBER_COOKIE)?.value;
  const active =
    rows.find((r) => r.chamber.id === preferredChamberId) ?? rows[0];

  return {
    user: {
      id: session.user.id,
      email: session.user.email,
      name: session.user.name,
    },
    chamber: active.chamber,
    membership: active.membership,
    role: active.membership.role as ChamberRole,
    memberships: rows.map((r) => ({
      chamberId: r.chamber.id,
      chamberName: r.chamber.name,
      role: r.membership.role as ChamberRole,
    })),
  };
});

export async function requireChamberContext(): Promise<ChamberContext> {
  const session = await requireSession();
  const ctx = await getChamberContext();
  if (!ctx) {
    redirect("/onboarding");
  }
  // Ensure session user matches context
  if (ctx.user.id !== session.user.id) {
    redirect("/sign-in");
  }
  return ctx;
}
