import type { ChamberRole } from "./rbac";

function fallbackLabel(value: string): string {
  const cleaned = value.trim().replaceAll("_", " ").toLowerCase();
  return cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : "—";
}

const CLIENT_TYPE_LABELS: Record<string, string> = {
  INDIVIDUAL: "Individual landlord",
  CORPORATE: "Corporate owner",
  ESTATE_TRUST: "Estate / family trust",
};

export function formatClientType(value: string): string {
  return CLIENT_TYPE_LABELS[value] ?? fallbackLabel(value);
}

const PROPERTY_TYPE_LABELS: Record<string, string> = {
  BLOCK_OF_FLATS: "Block of flats",
  COMMERCIAL_PLAZA: "Commercial plaza",
  DUPLEX: "Duplex",
  BUNGALOW: "Bungalow",
  WAREHOUSE: "Warehouse",
  BARE_LAND: "Bare land",
};

export function formatPropertyType(value: string): string {
  return PROPERTY_TYPE_LABELS[value] ?? fallbackLabel(value);
}

const UNIT_CATEGORY_LABELS: Record<string, string> = {
  RESIDENTIAL: "Residential",
  COMMERCIAL: "Commercial",
  INDUSTRIAL: "Industrial",
  LAND: "Land",
};

export function formatUnitCategory(value: string): string {
  return UNIT_CATEGORY_LABELS[value] ?? fallbackLabel(value);
}

const TENANCY_TYPE_LABELS: Record<string, string> = {
  WEEKLY: "Weekly tenancy",
  MONTHLY: "Monthly tenancy",
  QUARTERLY: "Quarterly tenancy",
  HALF_YEARLY: "Half-yearly tenancy",
  YEARLY: "Yearly tenancy",
  FIXED_TERM: "Fixed-term lease",
};

export function formatTenancyType(value: string): string {
  return TENANCY_TYPE_LABELS[value] ?? fallbackLabel(value);
}

const TENANCY_STATUS_LABELS: Record<string, string> = {
  ACTIVE: "Active",
  NOTICE_SERVED: "Notice served",
  IN_LITIGATION: "In court",
  TERMINATED: "Ended",
  RENEWED_ARCHIVED: "Renewed",
};

export function formatTenancyStatus(value: string): string {
  return TENANCY_STATUS_LABELS[value] ?? fallbackLabel(value);
}

const CYCLE_STATUS_LABELS: Record<string, string> = {
  OPEN: "Unpaid",
  PARTIALLY_PAID: "Partially paid",
  PAID: "Paid in full",
  WAIVED: "Settled (concession)",
  TERMINATED: "Ended",
};

export function formatCycleStatus(value: string): string {
  return CYCLE_STATUS_LABELS[value] ?? fallbackLabel(value);
}

const ENTRY_TYPE_LABELS: Record<string, string> = {
  RENT_PAYMENT: "Rent payment",
  MANAGEMENT_FEE: "Management fee",
  PROPERTY_EXPENSE: "Property expense",
  CLIENT_REMITTANCE: "Landlord payout",
  VOID_REVERSAL: "Payment reversal",
  CAUTION_DEPOSIT: "Caution deposit",
  SERVICE_CHARGE: "Service charge",
  AGENCY_FEE: "Agency fee",
  LEGAL_FEE: "Legal fee",
};

export function formatEntryType(value: string): string {
  return ENTRY_TYPE_LABELS[value] ?? fallbackLabel(value);
}

const FUND_BUCKET_LABELS: Record<string, string> = {
  LANDLORD_TRUST: "Landlord funds",
  CHAMBER_REVENUE: "Chamber fees",
  SERVICE_CHARGE: "Service charge",
  CAUTION_DEPOSIT: "Caution deposit",
};

export function formatFundBucket(value: string): string {
  return FUND_BUCKET_LABELS[value] ?? fallbackLabel(value);
}

const DOCUMENT_CATEGORY_LABELS: Record<string, string> = {
  TITLE_DEED: "Title deed / C of O",
  POWER_OF_ATTORNEY: "Power of Attorney",
  SURVEY_PLAN: "Survey plan",
  TENANCY_AGREEMENT: "Tenancy agreement",
  QUIT_NOTICE: "Notice to Quit",
  SEVEN_DAY_NOTICE: "7-Day Notice",
  PROOF_OF_SERVICE: "Proof of service",
  LANDLORD_INSTRUCTION: "Landlord instruction",
  PAYMENT_RECEIPT: "Payment receipt",
  EXPENSE_INVOICE: "Expense invoice",
  REMITTANCE_STATEMENT: "Payout statement",
  ID_CARD: "ID document",
  OTHER: "Other document",
};

export function formatDocumentCategory(value: string): string {
  return DOCUMENT_CATEGORY_LABELS[value] ?? fallbackLabel(value);
}

const NOTICE_TYPE_LABELS: Record<string, string> = {
  RENEWAL_DEMAND: "Rent renewal reminder",
  NOTICE_TO_QUIT: "Notice to Quit (Stage 1)",
  SEVEN_DAY_INTENTION: "7-Day Owner's Intention (Stage 2)",
};

export function formatNoticeType(value: string): string {
  return NOTICE_TYPE_LABELS[value] ?? fallbackLabel(value);
}

const NOTICE_STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draft",
  SERVED: "Served",
  EXPIRED: "Expired",
  WAIVED: "Withdrawn",
  SUPERSEDED: "Superseded",
};

export function formatNoticeStatus(value: string): string {
  return NOTICE_STATUS_LABELS[value] ?? fallbackLabel(value);
}

const REMITTANCE_STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draft",
  APPROVED: "Approved",
  PAID: "Paid out",
  VOIDED: "Cancelled",
};

export function formatRemittanceStatus(value: string): string {
  return REMITTANCE_STATUS_LABELS[value] ?? fallbackLabel(value);
}

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  BANK_TRANSFER: "Bank transfer",
  CHEQUE: "Cheque",
  CASH: "Cash",
  POS: "POS",
};

export function formatPaymentMethod(value: string): string {
  return PAYMENT_METHOD_LABELS[value] ?? fallbackLabel(value);
}

const SERVICE_METHOD_LABELS: Record<string, string> = {
  PERSONAL: "Personal service",
  SUBSTITUTED_PASTED: "Pasted on premises",
  COURIER: "Registered courier",
  EMAIL_WHATSAPP: "Email / WhatsApp",
  OTHER: "Other",
};

export function formatServiceMethod(value: string): string {
  return SERVICE_METHOD_LABELS[value] ?? fallbackLabel(value);
}

export const ROLE_LABELS: Record<ChamberRole, string> = {
  PRINCIPAL: "Principal",
  ASSOCIATE: "Associate",
  CLERK: "Clerk",
  ACCOUNTANT: "Accountant",
};

export const ROLE_DESCRIPTIONS: Record<ChamberRole, string> = {
  PRINCIPAL: "Full control of chamber, team, payouts & records",
  ASSOCIATE: "Manage properties, tenants, legal notices & files",
  CLERK: "Log rent payments, add landlords & draft notices",
  ACCOUNTANT: "Record payments, expenses & approve landlord payouts",
};

export function formatRole(role: string): string {
  return ROLE_LABELS[role as ChamberRole] ?? fallbackLabel(role);
}

const AUDIT_TABLE_LABELS: Record<string, string> = {
  ledger_entries: "Payments",
  remittances: "Payouts",
  statutory_notices: "Notices",
  documents: "Documents",
  tenancies: "Tenancies",
  chamber_memberships: "Team",
  clients: "Landlords",
  properties: "Properties",
  units: "Units",
  chambers: "Chamber",
};

export function formatAuditTable(table: string): string {
  return AUDIT_TABLE_LABELS[table] ?? fallbackLabel(table);
}

function metaString(meta: Record<string, unknown>, key: string): string | null {
  const val = meta[key];
  if (typeof val === "string" && val.trim()) return val.trim();
  return null;
}

/**
 * Translates raw audit_logs rows into clear, plain-English activity sentences
 * so non-technical lawyers never see raw SQL table names or JSON blobs.
 */
export function formatAuditEvent(
  action: string,
  targetTable: string,
  metadata: unknown,
): string {
  const meta =
    metadata && typeof metadata === "object"
      ? (metadata as Record<string, unknown>)
      : {};

  const receiptNo = metaString(meta, "receiptNumber");
  const statementNo = metaString(meta, "statementNumber");
  const title = metaString(meta, "title");
  const unitLabel = metaString(meta, "unitLabel");
  const fileName = metaString(meta, "fileName");
  const fullName = metaString(meta, "fullName") ?? metaString(meta, "name");
  const role = metaString(meta, "role");
  const reason = metaString(meta, "reason") ?? metaString(meta, "voidReason");
  const noticeType = metaString(meta, "noticeType");

  switch (action) {
    case "CHAMBER_CREATED":
      return fullName
        ? `Created chamber workspace "${fullName}"`
        : "Created chamber workspace";
    case "CHAMBER_UPDATED":
      return fullName
        ? `Updated chamber settings for "${fullName}"`
        : "Updated chamber settings";
    case "CLIENT_CREATED":
      return fullName ? `Added landlord ${fullName}` : "Added a new landlord";
    case "CLIENT_UPDATED":
      return fullName
        ? `Updated landlord profile for ${fullName}`
        : "Updated landlord profile";
    case "CLIENT_ARCHIVED":
      return "Archived landlord record";
    case "PROPERTY_CREATED":
      return title ? `Registered property "${title}"` : "Registered a property";
    case "PROPERTY_UPDATED":
      return title ? `Updated property "${title}"` : "Updated property details";
    case "PROPERTY_ARCHIVED":
      return "Archived property record";
    case "UNIT_CREATED":
      return unitLabel ? `Added unit "${unitLabel}"` : "Added a rentable unit";
    case "UNIT_UPDATED":
      return unitLabel
        ? `Updated unit "${unitLabel}"`
        : "Updated unit details";
    case "UNIT_OVERRIDE_UPDATED": {
      const ov = metaString(meta, "availabilityOverride");
      return ov && ov !== "NONE"
        ? `Changed unit hold status to ${fallbackLabel(ov).toLowerCase()}`
        : "Returned unit to normal availability";
    }
    case "TENANCY_ASSIGNED":
      return fullName
        ? `Assigned tenant ${fullName}${unitLabel ? ` to ${unitLabel}` : ""}`
        : "Assigned a tenant to a unit";
    case "TENANCY_UPDATED":
      return "Updated tenant and lease details";
    case "TENANCY_TERMINATED":
      return reason
        ? `Ended tenancy (${reason})`
        : "Ended tenancy and freed unit";
    case "RENT_PAYMENT_LOGGED":
      return receiptNo
        ? `Recorded rent payment (Receipt ${receiptNo})`
        : "Recorded a rent payment";
    case "RECEIPT_PDF_DOWNLOADED":
      return receiptNo
        ? `Downloaded rent receipt PDF (${receiptNo})`
        : "Downloaded rent receipt PDF";
    case "PROPERTY_EXPENSE_LOGGED":
      return "Recorded a property expense deduction";
    case "LEDGER_GROUP_VOIDED":
      return reason
        ? `Cancelled & reversed payment (${reason})`
        : "Cancelled & reversed a payment";
    case "REMITTANCE_CREATED":
      return statementNo
        ? `Drafted landlord payout statement ${statementNo}`
        : "Drafted a landlord payout statement";
    case "REMITTANCE_APPROVED":
      return statementNo
        ? `Approved payout statement ${statementNo}`
        : "Approved a landlord payout statement";
    case "REMITTANCE_PAID":
      return statementNo
        ? `Recorded bank payout for ${statementNo}`
        : "Recorded a landlord bank payout";
    case "REMITTANCE_VOIDED":
      return statementNo
        ? `Cancelled payout statement ${statementNo}${reason ? ` (${reason})` : ""}`
        : "Cancelled a payout statement";
    case "REMITTANCE_STATEMENT_PDF_DOWNLOADED":
      return statementNo
        ? `Downloaded payout statement PDF (${statementNo})`
        : "Downloaded payout statement PDF";
    case "NOTICE_DRAFTED":
    case "STATUTORY_NOTICE_DRAFTED":
      return noticeType
        ? `Drafted ${formatNoticeType(noticeType)}`
        : "Drafted a legal notice";
    case "STATUTORY_NOTICE_UPDATED":
      return noticeType
        ? `Updated ${formatNoticeType(noticeType)} draft`
        : "Updated a legal notice draft";
    case "NOTICE_VERIFIED":
    case "STATUTORY_NOTICE_VERIFIED":
      return "Counsel approved legal notice for service";
    case "NOTICE_SERVED":
    case "STATUTORY_NOTICE_SERVED":
      return "Recorded service of legal notice";
    case "NOTICE_WAIVED":
    case "STATUTORY_NOTICE_WAIVED":
      return reason
        ? `Withdrew legal notice (${reason})`
        : "Withdrew a legal notice";
    case "STATUTORY_NOTICE_PDF_DOWNLOADED":
      return noticeType
        ? `Downloaded ${formatNoticeType(noticeType)} PDF`
        : "Downloaded legal notice PDF";
    case "DOCUMENT_UPLOADED":
      return fileName
        ? `Uploaded "${fileName}" to private vault`
        : "Uploaded a document to private vault";
    case "DOCUMENT_DOWNLOADED":
      return fileName
        ? `Viewed private document "${fileName}"`
        : "Viewed a private document";
    case "MEMBER_ADDED":
    case "TEAM_MEMBER_ADDED":
      return fullName
        ? `Added ${fullName}${role ? ` as ${formatRole(role)}` : ""}`
        : "Added a team member";
    case "TEAM_MEMBER_INVITE_RESENT":
      return "Resent team invitation link";
    case "TEAM_MEMBER_INVITE_CANCELLED":
      return "Cancelled a pending team invitation";
    case "ROLE_PERMISSIONS_UPDATED":
      return "Updated chamber role permissions";
    case "MEMBER_ROLE_UPDATED":
    case "TEAM_MEMBER_ROLE_CHANGED":
      return role
        ? `Changed staff access level to ${formatRole(role)}`
        : "Updated staff access level";
    case "MEMBER_DEACTIVATED":
    case "TEAM_MEMBER_DEACTIVATED":
      return "Deactivated a team member";
    case "MEMBER_REACTIVATED":
    case "TEAM_MEMBER_REACTIVATED":
      return "Reactivated a team member";
    case "PORTFOLIO_CSV_IMPORTED":
      return "Imported portfolio spreadsheet";
    case "SAMPLE_PORTFOLIO_LOADED":
      return "Loaded sample Lagos portfolio";
    case "SAMPLE_PORTFOLIO_CLEARED":
      return "Cleared sample portfolio";
    case "PROFILE_UPDATED":
      return "Updated personal profile details";
    case "CHAMBER_LOGO_UPDATED":
      return "Updated chamber letterhead logo";
    case "CAUTION_DEPOSIT_SETTLED":
      return "Settled tenant caution deposit";
    case "SERVICE_CHARGE_LOGGED":
      return receiptNo
        ? `Recorded service charge payment (Receipt ${receiptNo})`
        : "Recorded a service charge payment";
    case "DOCUMENT_ARCHIVED":
      return fileName
        ? `Archived document "${fileName}"`
        : "Archived a vault document";
    case "LEDGER_EXPORTED":
      return "Exported ledger to CSV";
    case "RECEIPT_EMAILED":
      return receiptNo
        ? `Emailed PDF receipt (${receiptNo})`
        : "Emailed a PDF receipt";
    case "REMITTANCE_EMAILED":
      return statementNo
        ? `Emailed remittance statement (${statementNo})`
        : "Emailed a remittance statement";
    case "RENT_REMINDER_EMAILED":
      return "Emailed tenant rent reminder";
    case "RENT_CYCLE_OPENED": {
      const cycleNum =
        typeof meta.cycleNumber === "number" ? meta.cycleNumber : null;
      return cycleNum
        ? `Opened renewal rent cycle (Cycle #${cycleNum})`
        : "Opened next renewal rent cycle";
    }
    default: {
      const area = formatAuditTable(targetTable);
      return `${fallbackLabel(action)} (${area})`;
    }
  }
}
