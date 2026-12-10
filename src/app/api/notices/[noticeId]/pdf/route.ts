import { renderToBuffer } from "@react-pdf/renderer";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { withChamberContext } from "@/db";
import {
  auditLogs,
  clients,
  properties,
  statutoryNotices,
  tenancies,
  tenants,
  units,
  users,
} from "@/db/schema";
import { formatLongDate, todayIsoUtc } from "@/lib/dates";
import { formatMinorUnits } from "@/lib/money";
import { canAccessNotices } from "@/lib/rbac";
import { getChamberContext, getChamberWithBranding } from "@/lib/session";
import { StatutoryNoticeDocument } from "@/pdf/statutory-notice";

export const runtime = "nodejs";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _req: Request,
  context: { params: Promise<{ noticeId: string }> },
) {
  const ctx = await getChamberContext();
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canAccessNotices(ctx.permissions)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { noticeId } = await context.params;
  if (!UUID_RE.test(noticeId)) {
    return NextResponse.json({ error: "Invalid notice ID" }, { status: 400 });
  }

  const record = await withChamberContext(ctx.chamber.id, async (tx) => {
    const [row] = await tx
      .select({
        notice: statutoryNotices,
        tenancy: tenancies,
        tenant: tenants,
        unit: units,
        property: properties,
        client: clients,
        verifier: users,
      })
      .from(statutoryNotices)
      .innerJoin(
        tenancies,
        and(
          eq(tenancies.id, statutoryNotices.tenancyId),
          eq(tenancies.chamberId, statutoryNotices.chamberId),
        ),
      )
      .innerJoin(
        tenants,
        and(
          eq(tenants.id, tenancies.tenantId),
          eq(tenants.chamberId, tenancies.chamberId),
        ),
      )
      .innerJoin(
        units,
        and(
          eq(units.id, tenancies.unitId),
          eq(units.chamberId, tenancies.chamberId),
        ),
      )
      .innerJoin(
        properties,
        and(
          eq(properties.id, units.propertyId),
          eq(properties.chamberId, units.chamberId),
        ),
      )
      .innerJoin(
        clients,
        and(
          eq(clients.id, properties.clientId),
          eq(clients.chamberId, properties.chamberId),
        ),
      )
      .leftJoin(users, eq(users.id, statutoryNotices.counselVerifiedBy))
      .where(
        and(
          eq(statutoryNotices.id, noticeId),
          eq(statutoryNotices.chamberId, ctx.chamber.id),
        ),
      )
      .limit(1);

    if (!row) return null;

    await tx.insert(auditLogs).values({
      chamberId: ctx.chamber.id,
      actorUserId: ctx.user.id,
      action: "STATUTORY_NOTICE_PDF_DOWNLOADED",
      targetTable: "statutory_notices",
      targetId: row.notice.id,
      metadata: {
        noticeType: row.notice.noticeType,
        counselVerified: Boolean(row.notice.counselVerifiedAt),
      },
    });

    return row;
  });

  if (!record) {
    return NextResponse.json({ error: "Notice not found" }, { status: 404 });
  }

  const brandedChamber = await getChamberWithBranding(ctx.chamber);
  const pdfBuffer = await renderToBuffer(
    StatutoryNoticeDocument({
      chamber: brandedChamber,
      noticeId: record.notice.id,
      noticeType: record.notice.noticeType as
        | "RENEWAL_DEMAND"
        | "NOTICE_TO_QUIT"
        | "SEVEN_DAY_INTENTION",
      issuedDate: formatLongDate(record.notice.issuedDate || todayIsoUtc()),
      expiresDate: formatLongDate(
        record.notice.expiresDate || record.tenancy.currentCycleEnd,
      ),
      tenantName: record.tenant.fullName,
      landlordName: record.client.fullName,
      propertyTitle: record.property.title,
      propertyAddress: `${record.property.addressLine}, ${record.property.city}, ${record.property.state}`,
      unitLabel: record.unit.unitLabel,
      tenancyType: record.tenancy.tenancyType,
      jurisdictionState: record.tenancy.jurisdictionState,
      agreedRentFormatted: formatMinorUnits(
        record.tenancy.agreedRentMinor,
        record.tenancy.currency,
      ),
      counselVerified: Boolean(record.notice.counselVerifiedAt),
      verifiedByName: record.verifier?.fullName ?? null,
      landlordInstructionRef: record.notice.landlordInstructionRef,
      customBody: record.notice.customBody,
    }),
  );

  const fileName = `${record.notice.noticeType.toLowerCase()}-${record.notice.id.slice(0, 8)}.pdf`.replace(
    /[^A-Za-z0-9._-]/g,
    "_",
  );
  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${fileName}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
