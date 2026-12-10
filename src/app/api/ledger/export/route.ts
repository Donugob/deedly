import { and, desc, eq, gte, lte, type SQL } from "drizzle-orm";
import { NextResponse } from "next/server";
import { withChamberContext } from "@/db";
import { auditLogs, clients, ledgerEntries, properties } from "@/db/schema";
import { buildLedgerCsv } from "@/lib/csv";
import { todayIsoUtc } from "@/lib/dates";
import { canExportLedger } from "@/lib/rbac";
import { getChamberContext } from "@/lib/session";

export const runtime = "nodejs";

const VALID_BUCKETS = new Set([
  "LANDLORD_TRUST",
  "CHAMBER_REVENUE",
  "SERVICE_CHARGE",
  "CAUTION_DEPOSIT",
]);

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: Request) {
  const ctx = await getChamberContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canExportLedger(ctx.permissions)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const bucket = searchParams.get("bucket");
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const clientId = searchParams.get("clientId");
  const propertyId = searchParams.get("propertyId");

  const conditions: SQL[] = [eq(ledgerEntries.chamberId, ctx.chamber.id)];

  if (bucket && VALID_BUCKETS.has(bucket)) {
    conditions.push(eq(ledgerEntries.fundBucket, bucket));
  }
  if (from && ISO_DATE_RE.test(from)) {
    conditions.push(gte(ledgerEntries.transactionDate, from));
  }
  if (to && ISO_DATE_RE.test(to)) {
    conditions.push(lte(ledgerEntries.transactionDate, to));
  }
  if (clientId && UUID_RE.test(clientId)) {
    conditions.push(eq(ledgerEntries.clientId, clientId));
  }
  if (propertyId && UUID_RE.test(propertyId)) {
    conditions.push(eq(ledgerEntries.propertyId, propertyId));
  }

  const rows = await withChamberContext(ctx.chamber.id, async (tx) => {
    const data = await tx
      .select({
        transactionDate: ledgerEntries.transactionDate,
        receiptNumber: ledgerEntries.receiptNumber,
        clientName: clients.fullName,
        propertyTitle: properties.title,
        fundBucket: ledgerEntries.fundBucket,
        entryType: ledgerEntries.entryType,
        direction: ledgerEntries.direction,
        currency: ledgerEntries.currency,
        amountMinor: ledgerEntries.amountMinor,
        paymentMethod: ledgerEntries.paymentMethod,
        bankReference: ledgerEntries.bankReference,
        expenseInstructionRef: ledgerEntries.expenseInstructionRef,
        description: ledgerEntries.description,
      })
      .from(ledgerEntries)
      .innerJoin(
        clients,
        and(
          eq(clients.id, ledgerEntries.clientId),
          eq(clients.chamberId, ledgerEntries.chamberId),
        ),
      )
      .innerJoin(
        properties,
        and(
          eq(properties.id, ledgerEntries.propertyId),
          eq(properties.chamberId, ledgerEntries.chamberId),
        ),
      )
      .where(and(...conditions))
      .orderBy(desc(ledgerEntries.transactionDate), desc(ledgerEntries.createdAt))
      .limit(10_000);

    await tx.insert(auditLogs).values({
      chamberId: ctx.chamber.id,
      actorUserId: ctx.user.id,
      action: "LEDGER_EXPORTED",
      targetTable: "ledger_entries",
      targetId: ctx.chamber.id,
      metadata: {
        rowCount: data.length,
        bucket: bucket || "ALL",
        from: from || null,
        to: to || null,
        clientId: clientId || null,
      },
    });

    return data;
  });

  const csv = buildLedgerCsv(rows);
  const fileName = `deedly-ledger-${todayIsoUtc()}.csv`;

  const headers: Record<string, string> = {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="${fileName}"`,
    "Cache-Control": "private, no-store",
  };
  if (rows.length === 10_000) {
    headers["X-Export-Truncated"] = "true";
  }

  return new NextResponse(csv, {
    status: 200,
    headers,
  });
}
