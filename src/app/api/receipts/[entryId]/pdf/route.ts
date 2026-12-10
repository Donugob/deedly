import { NextResponse } from "next/server";
import { withChamberContext } from "@/db";
import { auditLogs } from "@/db/schema";
import { canExportLedger } from "@/lib/rbac";
import { getChamberContext, getChamberWithBranding } from "@/lib/session";
import { buildRentReceiptPdf } from "@/pdf/builders";

export const runtime = "nodejs";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  req: Request,
  context: { params: Promise<{ entryId: string }> },
) {
  const ctx = await getChamberContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canExportLedger(ctx.permissions)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { entryId } = await context.params;
  if (!UUID_RE.test(entryId)) {
    return NextResponse.json({ error: "Invalid receipt ID" }, { status: 400 });
  }

  // Ledger entries are strictly append-only (immutable), so revalidate via ETag
  const etag = `W/"rcp-${entryId}-${ctx.chamber.updatedAt.getTime()}"`;
  if (req.headers.get("if-none-match") === etag) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        ETag: etag,
        "Cache-Control": "private, max-age=300, must-revalidate",
      },
    });
  }

  const brandedChamber = await getChamberWithBranding(ctx.chamber);
  const built = await withChamberContext(ctx.chamber.id, async (tx) => {
    const res = await buildRentReceiptPdf(tx, brandedChamber, entryId);
    if (!res) return null;

    await tx.insert(auditLogs).values({
      chamberId: ctx.chamber.id,
      actorUserId: ctx.user.id,
      action: "RECEIPT_PDF_DOWNLOADED",
      targetTable: "ledger_entries",
      targetId: res.record.entry.id,
      metadata: { receiptNumber: res.record.entry.receiptNumber },
    });

    return res;
  });

  if (!built) {
    return NextResponse.json({ error: "Receipt not found" }, { status: 404 });
  }

  const safeName = built.receiptNumber.replace(/[^A-Za-z0-9._-]/g, "_");
  return new NextResponse(new Uint8Array(built.pdfBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${safeName}.pdf"`,
      ETag: etag,
      "Cache-Control": "private, max-age=300, must-revalidate",
    },
  });
}
