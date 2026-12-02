import { renderToBuffer } from "@react-pdf/renderer";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { withChamberContext } from "@/db";
import {
  auditLogs,
  clients,
  ledgerEntries,
  properties,
  tenancies,
  tenants,
  units,
  users,
} from "@/db/schema";
import { formatMinorUnits, minorToWords } from "@/lib/money";
import { getChamberContext } from "@/lib/session";
import { RentReceiptDocument } from "@/pdf/rent-receipt";

export const runtime = "nodejs";

export async function GET(
  _req: Request,
  context: { params: Promise<{ entryId: string }> },
) {
  const ctx = await getChamberContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { entryId } = await context.params;

  const record = await withChamberContext(ctx.chamber.id, async (tx) => {
    const [row] = await tx
      .select({
        entry: ledgerEntries,
        client: clients,
        property: properties,
        unit: units,
        tenant: tenants,
        recorder: users,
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
      .leftJoin(
        units,
        and(
          eq(units.id, ledgerEntries.unitId),
          eq(units.chamberId, ledgerEntries.chamberId),
        ),
      )
      .leftJoin(
        tenancies,
        and(
          eq(tenancies.id, ledgerEntries.tenancyId),
          eq(tenancies.chamberId, ledgerEntries.chamberId),
        ),
      )
      .leftJoin(
        tenants,
        and(
          eq(tenants.id, tenancies.tenantId),
          eq(tenants.chamberId, tenancies.chamberId),
        ),
      )
      .innerJoin(users, eq(users.id, ledgerEntries.recordedBy))
      .where(
        and(
          eq(ledgerEntries.id, entryId),
          eq(ledgerEntries.chamberId, ctx.chamber.id),
          eq(ledgerEntries.entryType, "RENT_PAYMENT"),
        ),
      )
      .limit(1);

    if (!row) return null;

    await tx.insert(auditLogs).values({
      chamberId: ctx.chamber.id,
      actorUserId: ctx.user.id,
      action: "RECEIPT_PDF_DOWNLOADED",
      targetTable: "ledger_entries",
      targetId: row.entry.id,
      metadata: { receiptNumber: row.entry.receiptNumber },
    });

    return row;
  });

  if (!record) {
    return NextResponse.json({ error: "Receipt not found" }, { status: 404 });
  }

  const receiptNo = record.entry.receiptNumber || record.entry.id.slice(0, 8);
  const pdfBuffer = await renderToBuffer(
    RentReceiptDocument({
      chamber: ctx.chamber,
      receiptNumber: receiptNo,
      transactionDate: record.entry.transactionDate,
      tenantName: record.tenant?.fullName ?? "Tenant",
      landlordName: record.client.fullName,
      propertyTitle: record.property.title,
      propertyAddress: `${record.property.addressLine}, ${record.property.city}, ${record.property.state}`,
      unitLabel: record.unit?.unitLabel ?? "Premises",
      periodStart: record.entry.periodCoveredStart,
      periodEnd: record.entry.periodCoveredEnd,
      paymentMethod: record.entry.paymentMethod,
      bankReference: record.entry.bankReference,
      amountFormatted: formatMinorUnits(
        record.entry.amountMinor,
        record.entry.currency,
      ),
      amountInWords: minorToWords(
        record.entry.amountMinor,
        record.entry.currency,
      ),
      description: record.entry.description,
      recordedByName: record.recorder.fullName,
    }),
  );

  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${receiptNo}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
