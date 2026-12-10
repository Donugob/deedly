import { renderToBuffer } from "@react-pdf/renderer";
import { and, eq, inArray } from "drizzle-orm";
import { db, type ChamberTx } from "@/db";
import {
  clients,
  ledgerEntries,
  properties,
  tenancies,
  tenants,
  units,
  users,
} from "@/db/schema";
import { formatDisplayDate, formatLongDate, todayIsoUtc } from "@/lib/dates";
import { formatRemittanceStatus } from "@/lib/labels";
import { formatMinorUnits, minorToWords } from "@/lib/money";
import { getRemittanceWithDetails } from "@/modules/remittances/service";
import type { ChamberLetterheadInfo } from "./letterhead";
import { RemittanceStatementDocument } from "./remittance-statement";
import { RentReceiptDocument } from "./rent-receipt";

export async function buildRentReceiptPdf(
  tx: ChamberTx,
  chamber: ChamberLetterheadInfo & { id: string },
  entryId: string,
) {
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
        eq(ledgerEntries.chamberId, chamber.id),
        inArray(ledgerEntries.entryType, [
          "RENT_PAYMENT",
          "SERVICE_CHARGE_PAYMENT",
        ]),
      ),
    )
    .limit(1);

  if (!row) return null;

  const receiptNumber = row.entry.receiptNumber || row.entry.id.slice(0, 8);
  const amountFormatted = formatMinorUnits(
    row.entry.amountMinor,
    row.entry.currency,
  );
  const pdfBuffer = await renderToBuffer(
    RentReceiptDocument({
      chamber,
      receiptNumber,
      transactionDate: formatLongDate(row.entry.transactionDate),
      tenantName: row.tenant?.fullName ?? "Tenant",
      landlordName: row.client.fullName,
      propertyTitle: row.property.title,
      propertyAddress: `${row.property.addressLine}, ${row.property.city}, ${row.property.state}`,
      unitLabel: row.unit?.unitLabel ?? "Premises",
      periodStart: row.entry.periodCoveredStart
        ? formatLongDate(row.entry.periodCoveredStart)
        : null,
      periodEnd: row.entry.periodCoveredEnd
        ? formatLongDate(row.entry.periodCoveredEnd)
        : null,
      paymentMethod: row.entry.paymentMethod,
      bankReference: row.entry.bankReference,
      amountFormatted,
      amountInWords: minorToWords(row.entry.amountMinor, row.entry.currency),
      description: row.entry.description,
      recordedByName: row.recorder.fullName,
    }),
  );

  return {
    record: row,
    receiptNumber,
    amountFormatted,
    pdfBuffer: Buffer.from(pdfBuffer),
  };
}

export async function buildRemittanceStatementPdf(
  tx: ChamberTx,
  chamber: ChamberLetterheadInfo & { id: string },
  remittanceId: string,
) {
  const detail = await getRemittanceWithDetails(tx, chamber.id, remittanceId);
  if (!detail) return null;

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
  const statusLabel = formatRemittanceStatus(detail.remittance.status);
  const grossCollectedFormatted = formatMinorUnits(
    detail.remittance.grossCollectedMinor,
    currency,
  );
  const totalDeductionsFormatted = formatMinorUnits(
    detail.remittance.totalDeductionsMinor,
    currency,
  );
  const netPayoutFormatted = formatMinorUnits(
    detail.remittance.netPayoutMinor,
    currency,
  );

  const pdfBuffer = await renderToBuffer(
    RemittanceStatementDocument({
      chamber,
      statementNumber: detail.remittance.statementNumber,
      status: statusLabel,
      issueDate: formatLongDate(
        detail.remittance.createdAt.toISOString().slice(0, 10) || todayIsoUtc(),
      ),
      paidDate: detail.remittance.paidAt
        ? formatLongDate(detail.remittance.paidAt.toISOString().slice(0, 10))
        : null,
      bankReference: detail.remittance.bankReference,
      clientName: detail.client.fullName,
      clientAddress: detail.client.residentialAddress,
      clientBankName: detail.client.bankName,
      clientAccountNumber: detail.client.accountNumber,
      clientAccountName: detail.client.accountName,
      grossCollectedFormatted,
      totalDeductionsFormatted,
      netPayoutFormatted,
      netPayoutInWords: minorToWords(detail.remittance.netPayoutMinor, currency),
      preparedByName: preparer?.fullName || "Chamber Staff",
      approvedByName: approver?.fullName || null,
      notes: detail.remittance.notes,
      items: detail.items.map(({ entry, propertyTitle, unitLabel }) => ({
        date: formatDisplayDate(entry.transactionDate),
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

  return {
    detail,
    statusLabel,
    grossCollectedFormatted,
    totalDeductionsFormatted,
    netPayoutFormatted,
    pdfBuffer: Buffer.from(pdfBuffer),
  };
}
