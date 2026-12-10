import { NextResponse } from "next/server";
import { withChamberContext } from "@/db";
import { checkRateLimit } from "@/lib/rate-limit";
import { ForbiddenError } from "@/lib/rbac";
import { getChamberContext } from "@/lib/session";
import { authorizeDocumentDownload } from "@/modules/vault/service";

export const runtime = "nodejs";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _req: Request,
  context: { params: Promise<{ documentId: string }> },
) {
  const ctx = await getChamberContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { documentId } = await context.params;
  if (!UUID_RE.test(documentId)) {
    return NextResponse.json({ error: "Invalid document ID." }, { status: 400 });
  }

  const rl = await checkRateLimit({
    key: `vault-dl:${ctx.chamber.id}:${ctx.user.id}`,
    windowSeconds: 600,
    max: 40,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many document downloads. Please wait a few minutes and try again." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }

  try {
    const { signedUrl } = await withChamberContext(ctx.chamber.id, (tx) =>
      authorizeDocumentDownload(tx, {
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        role: ctx.role,
        rolePermissions: ctx.chamber.rolePermissions,
        documentId,
      }),
    );

    return NextResponse.redirect(signedUrl, {
      status: 302,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    const msg = err instanceof Error ? err.message : "Unable to download document.";
    const status = msg === "Document not found." ? 404 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
