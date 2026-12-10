"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  CHAMBER_ROLES,
  type ChamberRolePermissions,
} from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { formStr } from "@/lib/utils";
import {
  addChamberMember,
  cancelPendingMemberInvite,
  resendChamberMemberInvite,
  setMemberActiveStatus,
  updateChamberRolePermissions,
  updateMemberRole,
} from "./service";

export type TeamActionResult =
  | { ok: true }
  | { ok: false; error: string };

export type AddMemberActionResult =
  | {
      ok: true;
      data: {
        emailSent: boolean;
      };
    }
  | { ok: false; error: string };

export type ResendInviteActionResult =
  | {
      ok: true;
      data: {
        email: string;
        fullName: string;
        emailSent: boolean;
      };
    }
  | { ok: false; error: string };

const addSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(255),
  email: z.string().trim().email("Valid email address is required"),
  role: z.enum(CHAMBER_ROLES),
});

export async function addMemberAction(
  formData: FormData,
): Promise<AddMemberActionResult> {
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

  const rl = await checkRateLimit({
    key: `team-invite:${ctx.chamber.id}`,
    windowSeconds: 3600,
    max: 20,
  });
  if (!rl.allowed) {
    return {
      ok: false,
      error: "Too many team invitations sent recently. Please wait before inviting more members.",
    };
  }

  try {
    const result = await addChamberMember({
      chamberId: ctx.chamber.id,
      actorUserId: ctx.user.id,
      actorRole: ctx.role,
      fullName: parsed.data.fullName,
      email: parsed.data.email,
      role: parsed.data.role,
    });
    revalidatePath("/settings/team");
    return {
      ok: true,
      data: {
        emailSent: result.emailSent,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to add team member.",
    };
  }
}

export async function resendInviteAction(
  membershipId: string,
): Promise<ResendInviteActionResult> {
  const ctx = await requireChamberContext();
  if (!z.string().uuid().safeParse(membershipId).success) {
    return { ok: false, error: "Invalid team membership identifier." };
  }
  const rl = await checkRateLimit({
    key: `team-invite:${ctx.chamber.id}`,
    windowSeconds: 3600,
    max: 20,
  });
  if (!rl.allowed) {
    return {
      ok: false,
      error: "Too many invitation emails sent recently. Please wait before resending.",
    };
  }
  try {
    const result = await resendChamberMemberInvite({
      chamberId: ctx.chamber.id,
      actorUserId: ctx.user.id,
      actorRole: ctx.role,
      membershipId,
    });
    revalidatePath("/settings/team");
    return {
      ok: true,
      data: {
        email: result.email,
        fullName: result.fullName,
        emailSent: result.emailSent,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Unable to resend invitation.",
    };
  }
}

export async function cancelInviteAction(
  membershipId: string,
): Promise<TeamActionResult> {
  const ctx = await requireChamberContext();
  if (!z.string().uuid().safeParse(membershipId).success) {
    return { ok: false, error: "Invalid team membership identifier." };
  }
  try {
    await cancelPendingMemberInvite({
      chamberId: ctx.chamber.id,
      actorUserId: ctx.user.id,
      actorRole: ctx.role,
      membershipId,
    });
    revalidatePath("/settings/team");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Unable to cancel invitation.",
    };
  }
}

export async function updateMemberRoleAction(
  membershipId: string,
  newRole: (typeof CHAMBER_ROLES)[number],
): Promise<TeamActionResult> {
  const ctx = await requireChamberContext();
  const parsed = z
    .object({
      membershipId: z.string().uuid("Invalid team membership identifier."),
      newRole: z.enum(CHAMBER_ROLES),
    })
    .safeParse({ membershipId, newRole });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid role update.",
    };
  }
  try {
    await updateMemberRole({
      chamberId: ctx.chamber.id,
      actorUserId: ctx.user.id,
      actorRole: ctx.role,
      membershipId: parsed.data.membershipId,
      newRole: parsed.data.newRole,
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
  const parsed = z
    .object({
      membershipId: z.string().uuid("Invalid team membership identifier."),
      isActive: z.boolean(),
    })
    .safeParse({ membershipId, isActive });
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid member status update.",
    };
  }
  try {
    await setMemberActiveStatus({
      chamberId: ctx.chamber.id,
      actorUserId: ctx.user.id,
      actorRole: ctx.role,
      membershipId: parsed.data.membershipId,
      isActive: parsed.data.isActive,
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

export async function updateRolePermissionsAction(
  rolePermissions: ChamberRolePermissions | null,
): Promise<TeamActionResult> {
  const ctx = await requireChamberContext();
  try {
    await updateChamberRolePermissions({
      chamberId: ctx.chamber.id,
      actorUserId: ctx.user.id,
      actorRole: ctx.role,
      rolePermissions,
    });
    revalidatePath("/", "layout");
    revalidatePath("/settings/team");
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to save role permissions.",
    };
  }
}
