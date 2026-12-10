"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { db, withChamberContext } from "@/db";
import { auditLogs, users } from "@/db/schema";
import { auth } from "@/lib/auth";
import { requireChamberContext } from "@/lib/session";
import { formStr } from "@/lib/utils";

export type AccountActionResult =
  | { ok: true; message?: string }
  | { ok: false; error: string };

const profileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(120, "Full name is too long."),
  scnNumber: z
    .string()
    .trim()
    .max(50, "SCN enrollment number is too long.")
    .optional()
    .or(z.literal("")),
});

export async function updateProfileAction(
  formData: FormData,
): Promise<AccountActionResult> {
  const ctx = await requireChamberContext();
  const parsed = profileSchema.safeParse({
    fullName: formStr(formData, "fullName"),
    scnNumber: formStr(formData, "scnNumber"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid profile details.",
    };
  }

  const nextScn = parsed.data.scnNumber?.trim() || null;

  try {
    await db
      .update(users)
      .set({
        fullName: parsed.data.fullName,
        scnNumber: nextScn,
        updatedAt: new Date(),
      })
      .where(eq(users.id, ctx.user.id));

    await withChamberContext(ctx.chamber.id, async (tx) => {
      await tx.insert(auditLogs).values({
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        action: "PROFILE_UPDATED",
        targetTable: "users",
        targetId: ctx.user.id,
        metadata: {
          fullName: parsed.data.fullName,
          scnNumber: nextScn,
        },
      });
    });

    revalidatePath("/", "layout");
    revalidatePath("/settings/account");
    return { ok: true, message: "Profile updated." };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Unable to update profile right now.",
    };
  }
}

export async function resendVerificationEmailAction(): Promise<AccountActionResult> {
  const ctx = await requireChamberContext();
  if (ctx.user.emailVerified) {
    return { ok: true, message: "Your email is already verified." };
  }

  try {
    const reqHeaders = await headers();
    await auth.api.sendVerificationEmail({
      body: {
        email: ctx.user.email,
        callbackURL: "/verify-email?done=1",
      },
      headers: reqHeaders,
    });
    return {
      ok: true,
      message: `Verification link sent to ${ctx.user.email}.`,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to send verification email right now.",
    };
  }
}

export async function completeOnboardingTourAction(): Promise<AccountActionResult> {
  const ctx = await requireChamberContext();
  try {
    await db
      .update(users)
      .set({
        onboardingTourCompletedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(users.id, ctx.user.id));

    revalidatePath("/", "layout");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to save tour completion right now.",
    };
  }
}
