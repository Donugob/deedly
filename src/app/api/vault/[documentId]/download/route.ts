import { NextResponse } from "next/server";
import { withChamberContext } from "@/db";
import { ForbiddenError } from "@/lib/rbac";
import { getChamberContext } from "@/lib/session";
import { authorizeDocumentDownload } from "@/modules/vault/service";

export const runtime = "nodejs";

export async function GET(
  _req: Request,
  context: { params: Promise<{ documentId: string }> },
) {
  const ctx = await getChamberContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { documentId } = await context.params;

  try {
    const { signedUrl } = await withChamberContext(ctx.chamber.id, (tx) =>
      authorizeDocumentDownload(tx, {
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        role: ctx.role,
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
