import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users, verifications } from "@/db/schema";
import {
  ResetPasswordForm,
  type ResetTokenState,
} from "./reset-password-form";

export const dynamic = "force-dynamic";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string; mode?: string }>;
}) {
  const { token, error, mode } = await searchParams;
  const isInvite = mode === "invite";

  let tokenState: ResetTokenState = {
    valid: false,
    isInvite,
  };

  if (token && !error) {
    const [verification] = await db
      .select()
      .from(verifications)
      .where(eq(verifications.identifier, `reset-password:${token}`))
      .limit(1);

    if (verification && verification.expiresAt > new Date()) {
      const [user] = await db
        .select({ email: users.email, fullName: users.fullName })
        .from(users)
        .where(eq(users.id, verification.value))
        .limit(1);

      if (user) {
        tokenState = {
          valid: true,
          token,
          email: user.email,
          fullName: user.fullName,
          isInvite,
        };
      }
    }
  }

  return <ResetPasswordForm tokenState={tokenState} />;
}
