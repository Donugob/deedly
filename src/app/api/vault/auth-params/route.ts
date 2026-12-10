import { NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { hasPermission } from "@/lib/rbac";
import { getChamberContext } from "@/lib/session";
import { getImageKitStorageProvider } from "@/lib/storage";

export const runtime = "nodejs";

export async function POST() {
  const ctx = await getChamberContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasPermission(ctx.role, "vault:write", ctx.chamber.rolePermissions)) {
    return NextResponse.json(
      { error: "Forbidden: role cannot upload documents to the vault." },
      { status: 403 },
    );
  }

  const rl = await checkRateLimit({
    key: `vault-auth:${ctx.chamber.id}:${ctx.user.id}`,
    windowSeconds: 600,
    max: 20,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many upload requests. Please wait a few minutes and try again." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }

  const storage = getImageKitStorageProvider();
  if (!storage.isConfigured()) {
    return NextResponse.json(
      { error: "ImageKit document storage is not configured." },
      { status: 503 },
    );
  }

  const params = storage.getUploadAuthParams(ctx.chamber.id);
  return NextResponse.json(params, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
