"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { CHAMBER_ROLES } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { formStr } from "@/lib/utils";
import {
  addChamberMember,
  setMemberActiveStatus,
  updateMemberRole,
} from "./service";

export type TeamActionResult =
  | { ok: true }
  | { ok: false; error: string };

const addSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(255),
  email: z.string().trim().email("Valid email address is required"),
  role: z.enum(CHAMBER_ROLES),
});

export async function addMemberAction(
  formData: FormData,
): Promise<TeamActionResult> {
  const ctx = await requireChamberContext();
  const parsed = addSchema.safeParse({
    fullName: formStr(formData, "fullName"),
    email: formStr(formData, "email"),
    role: formStr(formData, "role"),
  });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid member details.",
    };
  }

  try {
    await addChamberMember({
      chamberId: ctx.chamber.id,
      actorUserId: ctx.user.id,
      actorRole: ctx.role,
      fullName: parsed.data.fullName,
      email: parsed.data.email,
      role: parsed.data.role,
    });
    revalidatePath("/settings/team");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to add team member.",
    };
  }
}

export async function updateMemberRoleAction(
  membershipId: string,
  newRole: (typeof CHAMBER_ROLES)[number],
): Promise<TeamActionResult> {
  const ctx = await requireChamberContext();
  try {
    await updateMemberRole({
      chamberId: ctx.chamber.id,
      actorUserId: ctx.user.id,
      actorRole: ctx.role,
      membershipId,
      newRole,
    });
    revalidatePath("/settings/team");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to update role.",
    };
  }
}

export async function toggleMemberActiveAction(
  membershipId: string,
  isActive: boolean,
): Promise<TeamActionResult> {
  const ctx = await requireChamberContext();
  try {
    await setMemberActiveStatus({
      chamberId: ctx.chamber.id,
      actorUserId: ctx.user.id,
      actorRole: ctx.role,
      membershipId,
      isActive,
    });
    revalidatePath("/settings/team");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Unable to update member status.",
    };
  }
}
