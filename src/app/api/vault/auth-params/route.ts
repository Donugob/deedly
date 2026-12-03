import { NextResponse } from "next/server";
import { hasPermission } from "@/lib/rbac";
import { getChamberContext } from "@/lib/session";
import { getImageKitStorageProvider } from "@/lib/storage";

export const runtime = "nodejs";

export async function POST() {
  const ctx = await getChamberContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasPermission(ctx.role, "vault:write")) {
    return NextResponse.json(
      { error: "Forbidden: role cannot upload documents to the vault." },
      { status: 403 },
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
