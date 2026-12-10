"use server";

import { revalidatePath } from "next/cache";
import { withChamberContext } from "@/db";
import { assertPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import {
  loadSamplePortfolio,
  purgeSamplePortfolio,
} from "@/modules/demo/service";

export interface SampleActionResult {
  ok: boolean;
  error?: string;
}

/**
 * Seeds a realistic Lagos chamber portfolio once so first-time users can
 * explore Clients, Properties, Units, Tenancies, Notices, and Payments
 * before entering real data.
 */
export async function loadSamplePortfolioAction(): Promise<SampleActionResult> {
  const ctx = await requireChamberContext();
  assertPermission(ctx.role, "chamber:manage", ctx.chamber.rolePermissions);

  try {
    await withChamberContext(ctx.chamber.id, async (tx) => {
      await loadSamplePortfolio(tx, {
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        defaultCurrency: ctx.chamber.defaultCurrency,
      });
    });

    revalidatePath("/dashboard");
    revalidatePath("/clients");
    revalidatePath("/properties");
    revalidatePath("/tenancies");
    revalidatePath("/notices");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to load sample portfolio.",
    };
  }
}

/**
 * Physically purges the sample portfolio AND every dependent record created
 * on top of it (payments, reversals, expenses, remittances, notices, tenants,
 * documents), while leaving all real chamber records 100% untouched.
 */
export async function clearSamplePortfolioAction(): Promise<SampleActionResult> {
  const ctx = await requireChamberContext();
  assertPermission(ctx.role, "chamber:manage", ctx.chamber.rolePermissions);

  try {
    await withChamberContext(ctx.chamber.id, async (tx) => {
      await purgeSamplePortfolio(tx, {
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
      });
    });

    revalidatePath("/dashboard");
    revalidatePath("/clients");
    revalidatePath("/properties");
    revalidatePath("/tenancies");
    revalidatePath("/notices");
    revalidatePath("/ledger");
    revalidatePath("/remittances");
    revalidatePath("/vault");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to clear sample portfolio.",
    };
  }
}
