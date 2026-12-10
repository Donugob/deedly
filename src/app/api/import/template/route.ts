import { NextResponse } from "next/server";
import { canAccessImport } from "@/lib/rbac";
import { getChamberContext } from "@/lib/session";
import { CSV_TEMPLATE_SAMPLE } from "@/modules/import/parser";

export async function GET() {
  const ctx = await getChamberContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canAccessImport(ctx.permissions)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  return new NextResponse(CSV_TEMPLATE_SAMPLE, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="deedly-portfolio-template.csv"',
      "Cache-Control": "no-store",
    },
  });
}
