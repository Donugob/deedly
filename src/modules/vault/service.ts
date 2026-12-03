import { and, eq, isNull } from "drizzle-orm";
import type { ChamberTx } from "@/db";
import { auditLogs, documents } from "@/db/schema";
import {
  assertPermission,
  ForbiddenError,
  hasPermission,
  type ChamberRole,
} from "@/lib/rbac";
import {
  getImageKitStorageProvider,
  type StorageProvider,
} from "@/lib/storage";

export const DOCUMENT_CATEGORIES = [
  "TITLE_DEED",
  "POWER_OF_ATTORNEY",
  "SURVEY_PLAN",
  "TENANCY_AGREEMENT",
  "QUIT_NOTICE",
  "SEVEN_DAY_NOTICE",
  "PROOF_OF_SERVICE",
  "LANDLORD_INSTRUCTION",
  "PAYMENT_RECEIPT",
  "EXPENSE_INVOICE",
  "REMITTANCE_STATEMENT",
  "ID_CARD",
  "OTHER",
] as const;

export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

export const FINANCIAL_DOCUMENT_CATEGORIES: ReadonlySet<string> = new Set([
  "PAYMENT_RECEIPT",
  "EXPENSE_INVOICE",
  "REMITTANCE_STATEMENT",
]);

export const ALLOWED_VAULT_MIME_TYPES: ReadonlySet<string> = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export function canRoleReadCategory(
  role: ChamberRole,
  category: string,
): boolean {
  if (hasPermission(role, "vault:read_all")) return true;
  if (
    hasPermission(role, "vault:read_financial") &&
    FINANCIAL_DOCUMENT_CATEGORIES.has(category)
  ) {
    return true;
  }
  return false;
}

export interface ConfirmDocumentUploadInput {
  chamberId: string;
  actorUserId: string;
  role: ChamberRole;
  documentCategory: DocumentCategory;
  fileName: string;
  storageKey: string;
  storageFileId?: string | null;
  sha256Checksum?: string | null;
  mimeType: string;
  fileSizeBytes: bigint;
  clientId?: string | null;
  propertyId?: string | null;
  unitId?: string | null;
  tenancyId?: string | null;
  ledgerEntryId?: string | null;
  statutoryNoticeId?: string | null;
  remittanceId?: string | null;
}

export async function confirmDocumentUpload(
  tx: ChamberTx,
  input: ConfirmDocumentUploadInput,
) {
  assertPermission(input.role, "vault:write");

  const maxMb = Number(process.env.VAULT_MAX_UPLOAD_MB) || 25;
  const maxBytes = BigInt(maxMb) * 1024n * 1024n;

  if (input.fileSizeBytes <= 0n || input.fileSizeBytes > maxBytes) {
    throw new Error(
      `File size must be between 1 byte and ${maxMb} MB.`,
    );
  }
  if (!ALLOWED_VAULT_MIME_TYPES.has(input.mimeType)) {
    throw new Error(
      "Unsupported file type. Only PDF, JPEG, PNG, and WebP documents are permitted.",
    );
  }

  const expectedPrefix = `/deedly/${input.chamberId}/`;
  const normalizedKey = input.storageKey.startsWith("/")
    ? input.storageKey
    : `/${input.storageKey}`;
  if (!normalizedKey.startsWith(expectedPrefix)) {
    throw new Error(
      "Storage key does not belong to this chamber's isolated folder.",
    );
  }

  const hasEntityLink = Boolean(
    input.clientId ||
      input.propertyId ||
      input.unitId ||
      input.tenancyId ||
      input.ledgerEntryId ||
      input.statutoryNoticeId ||
      input.remittanceId,
  );
  if (!hasEntityLink) {
    throw new Error(
      "Document must be linked to at least one client, property, unit, tenancy, notice, ledger entry, or remittance.",
    );
  }

  const [created] = await tx
    .insert(documents)
    .values({
      chamberId: input.chamberId,
      clientId: input.clientId || null,
      propertyId: input.propertyId || null,
      unitId: input.unitId || null,
      tenancyId: input.tenancyId || null,
      ledgerEntryId: input.ledgerEntryId || null,
      statutoryNoticeId: input.statutoryNoticeId || null,
      remittanceId: input.remittanceId || null,
      documentCategory: input.documentCategory,
      fileName: input.fileName.trim().slice(0, 255),
      storageKey: normalizedKey,
      storageFileId: input.storageFileId?.trim() || null,
      sha256Checksum: input.sha256Checksum?.trim() || null,
      mimeType: input.mimeType,
      fileSizeBytes: input.fileSizeBytes,
      uploadedBy: input.actorUserId,
    })
    .returning();

  await tx.insert(auditLogs).values({
    chamberId: input.chamberId,
    actorUserId: input.actorUserId,
    action: "DOCUMENT_UPLOADED",
    targetTable: "documents",
    targetId: created.id,
    metadata: {
      documentCategory: input.documentCategory,
      fileName: created.fileName,
      mimeType: created.mimeType,
      fileSizeBytes: created.fileSizeBytes.toString(),
    },
  });

  return created;
}

export async function authorizeDocumentDownload(
  tx: ChamberTx,
  input: {
    chamberId: string;
    actorUserId: string;
    role: ChamberRole;
    documentId: string;
    storage?: StorageProvider;
  },
) {
  const [doc] = await tx
    .select()
    .from(documents)
    .where(
      and(
        eq(documents.id, input.documentId),
        eq(documents.chamberId, input.chamberId),
        isNull(documents.archivedAt),
      ),
    )
    .limit(1);

  if (!doc) {
    throw new Error("Document not found.");
  }

  if (!canRoleReadCategory(input.role, doc.documentCategory)) {
    throw new ForbiddenError(
      `Role ${input.role} is not permitted to access ${doc.documentCategory} documents.`,
    );
  }

  const storage = input.storage ?? getImageKitStorageProvider();
  const signedUrl = storage.getSignedDownloadUrl(doc.storageKey);

  await tx.insert(auditLogs).values({
    chamberId: input.chamberId,
    actorUserId: input.actorUserId,
    action: "DOCUMENT_ACCESSED",
    targetTable: "documents",
    targetId: doc.id,
    metadata: {
      documentCategory: doc.documentCategory,
      fileName: doc.fileName,
    },
  });

  return { document: doc, signedUrl };
}
