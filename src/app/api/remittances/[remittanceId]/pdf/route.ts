import { NextResponse } from "next/server";
import { withChamberContext } from "@/db";
import { auditLogs } from "@/db/schema";
import { canAccessRemittances } from "@/lib/rbac";
import { getChamberContext, getChamberWithBranding } from "@/lib/session";
import { buildRemittanceStatementPdf } from "@/pdf/builders";

export const runtime = "nodejs";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  req: Request,
  context: { params: Promise<{ remittanceId: string }> },
) {
  const ctx = await getChamberContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canAccessRemittances(ctx.permissions)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { remittanceId } = await context.params;
  if (!UUID_RE.test(remittanceId)) {
    return NextResponse.json({ error: "Invalid remittance ID" }, { status: 400 });
  }

  const brandedChamber = await getChamberWithBranding(ctx.chamber);
  const built = await withChamberContext(ctx.chamber.id, async (tx) => {
    const res = await buildRemittanceStatementPdf(tx, brandedChamber, remittanceId);
    if (!res) return null;

    await tx.insert(auditLogs).values({
      chamberId: ctx.chamber.id,
      actorUserId: ctx.user.id,
      action: "REMITTANCE_STATEMENT_PDF_DOWNLOADED",
      targetTable: "remittances",
      targetId: res.detail.remittance.id,
      metadata: { statementNumber: res.detail.remittance.statementNumber },
    });

    return res;
  });

  if (!built) {
    return NextResponse.json({ error: "Statement not found" }, { status: 404 });
  }

  const isFinalized =
    built.detail.remittance.status === "PAID" ||
    built.detail.remittance.status === "VOIDED";
  const etag = isFinalized
    ? `W/"stm-${built.detail.remittance.id}-${built.detail.remittance.updatedAt.getTime()}-${ctx.chamber.updatedAt.getTime()}"`
    : null;

  if (etag && req.headers.get("if-none-match") === etag) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        ETag: etag,
        "Cache-Control": "private, max-age=300, must-revalidate",
      },
    });
  }

  const safeName = built.detail.remittance.statementNumber.replace(
    /[^A-Za-z0-9._-]/g,
    "_",
  );
  return new NextResponse(new Uint8Array(built.pdfBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${safeName}.pdf"`,
      ...(etag
        ? {
            ETag: etag,
            "Cache-Control": "private, max-age=300, must-revalidate",
          }
        : { "Cache-Control": "private, no-store" }),
    },
  });
}
