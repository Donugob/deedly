import { redirect } from "next/navigation";
import { getChamberContext, getSession } from "@/lib/session";
import { VerifyEmailClient } from "./verify-email-client";

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{
    email?: string;
    error?: string;
    done?: string;
  }>;
}) {
  const { email, error, done } = await searchParams;
  const session = await getSession();

  if (session?.user?.emailVerified && !error) {
    const ctx = await getChamberContext();
    redirect(ctx ? "/dashboard" : "/onboarding");
  }

  return (
    <VerifyEmailClient
      initialEmail={email || session?.user?.email || ""}
      errorCode={error || null}
      isDone={done === "1"}
    />
  );
}
