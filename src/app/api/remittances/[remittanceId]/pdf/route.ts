import { renderToBuffer } from "@react-pdf/renderer";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, withChamberContext } from "@/db";
import { auditLogs, users } from "@/db/schema";
import { todayIsoUtc } from "@/lib/dates";
import { formatMinorUnits, minorToWords } from "@/lib/money";
import { getChamberContext } from "@/lib/session";
import { getRemittanceWithDetails } from "@/modules/remittances/service";
import { RemittanceStatementDocument } from "@/pdf/remittance-statement";

export const runtime = "nodejs";

export async function GET(
  _req: Request,
  context: { params: Promise<{ remittanceId: string }> },
) {
  const ctx = await getChamberContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { remittanceId } = await context.params;

  const detail = await withChamberContext(ctx.chamber.id, async (tx) => {
    const res = await getRemittanceWithDetails(tx, ctx.chamber.id, remittanceId);
    if (!res) return null;

    await tx.insert(auditLogs).values({
      chamberId: ctx.chamber.id,
      actorUserId: ctx.user.id,
      action: "REMITTANCE_STATEMENT_PDF_DOWNLOADED",
      targetTable: "remittances",
      targetId: res.remittance.id,
      metadata: { statementNumber: res.remittance.statementNumber },
    });

    return res;
  });

  if (!detail) {
    return NextResponse.json({ error: "Statement not found" }, { status: 404 });
  }

  const [preparer] = await db
    .select({ fullName: users.fullName })
    .from(users)
    .where(eq(users.id, detail.remittance.preparedBy))
    .limit(1);

  const approver = detail.remittance.approvedBy
    ? (
        await db
          .select({ fullName: users.fullName })
          .from(users)
          .where(eq(users.id, detail.remittance.approvedBy))
          .limit(1)
      )[0]
    : null;

  const currency = detail.remittance.currency.trim();
  const pdfBuffer = await renderToBuffer(
    RemittanceStatementDocument({
      chamber: {
        name: ctx.chamber.name,
        address: ctx.chamber.address,
        email: ctx.chamber.email,
        phone: ctx.chamber.phone,
        rcNumber: ctx.chamber.rcNumber,
        letterheadHeader: ctx.chamber.letterheadHeader,
        letterheadFooter: ctx.chamber.letterheadFooter,
      },
      statementNumber: detail.remittance.statementNumber,
      status: detail.remittance.status,
      issueDate: detail.remittance.createdAt.toISOString().slice(0, 10) || todayIsoUtc(),
      paidDate: detail.remittance.paidAt
        ? detail.remittance.paidAt.toISOString().slice(0, 10)
        : null,
      bankReference: detail.remittance.bankReference,
      clientName: detail.client.fullName,
      clientAddress: detail.client.residentialAddress,
      clientBankName: detail.client.bankName,
      clientAccountNumber: detail.client.accountNumber,
      clientAccountName: detail.client.accountName,
      grossCollectedFormatted: formatMinorUnits(
        detail.remittance.grossCollectedMinor,
        currency,
      ),
      totalDeductionsFormatted: formatMinorUnits(
        detail.remittance.totalDeductionsMinor,
        currency,
      ),
      netPayoutFormatted: formatMinorUnits(
        detail.remittance.netPayoutMinor,
        currency,
      ),
      netPayoutInWords: minorToWords(detail.remittance.netPayoutMinor, currency),
      preparedByName: preparer?.fullName || "Chamber Staff",
      approvedByName: approver?.fullName || null,
      notes: detail.remittance.notes,
      items: detail.items.map(({ entry, propertyTitle, unitLabel }) => ({
        date: entry.transactionDate,
        propertyTitle,
        unitLabel,
        entryType: entry.entryType,
        description: entry.description,
        reference: entry.receiptNumber || entry.expenseInstructionRef || null,
        creditFormatted:
          entry.direction === "CREDIT"
            ? formatMinorUnits(entry.amountMinor, currency)
            : "—",
        debitFormatted:
          entry.direction === "DEBIT"
            ? formatMinorUnits(entry.amountMinor, currency)
            : "—",
      })),
    }),
  );

  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${detail.remittance.statementNumber}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
