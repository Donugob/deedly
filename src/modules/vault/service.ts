import path from "node:path";
import { and, eq, isNull } from "drizzle-orm";
import type { ChamberTx } from "@/db";
import { auditLogs, documents } from "@/db/schema";
import {
  assertPermission,
  ForbiddenError,
  hasPermission,
  type ChamberRole,
  type ChamberRolePermissions,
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

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAFE_SEGMENT_RE = /^[A-Za-z0-9._-]+$/;

/**
 * Strictly validates that a vault storage key resides directly inside the
 * chamber's isolated folder with zero path traversal, encoding tricks, or
 * query/fragment injection.
 */
export function validateVaultStorageKey(
  chamberId: string,
  storageKey: string,
): string {
  if (!UUID_RE.test(chamberId)) {
    throw new Error("Invalid chamber identifier for vault storage.");
  }
  const raw = storageKey.trim();
  const normalized = raw.startsWith("/") ? raw : `/${raw}`;

  if (
    !normalized ||
    normalized.includes("..") ||
    normalized.includes("\\") ||
    normalized.includes("%") ||
    normalized.includes("?") ||
    normalized.includes("#") ||
    /[\x00-\x1f\x7f]/.test(normalized)
  ) {
    throw new Error(
      "Storage key does not belong to this chamber's isolated folder.",
    );
  }

  if (path.posix.normalize(normalized) !== normalized) {
    throw new Error(
      "Storage key does not belong to this chamber's isolated folder.",
    );
  }

  const expectedPrefix = `/deedly/${chamberId}/`;
  if (!normalized.startsWith(expectedPrefix)) {
    throw new Error(
      "Storage key does not belong to this chamber's isolated folder.",
    );
  }

  const filePart = normalized.slice(expectedPrefix.length);
  if (
    !filePart ||
    filePart.includes("/") ||
    filePart === "." ||
    filePart === ".." ||
    !SAFE_SEGMENT_RE.test(filePart)
  ) {
    throw new Error(
      "Storage key does not belong to this chamber's isolated folder.",
    );
  }

  return normalized;
}

export function canRoleReadCategory(
  role: ChamberRole,
  category: string,
  rolePermissions?: ChamberRolePermissions | null,
): boolean {
  if (hasPermission(role, "vault:read_all", rolePermissions)) return true;
  if (
    hasPermission(role, "vault:read_financial", rolePermissions) &&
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
  rolePermissions?: ChamberRolePermissions | null;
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
  storage?: StorageProvider;
}

export async function confirmDocumentUpload(
  tx: ChamberTx,
  input: ConfirmDocumentUploadInput,
) {
  assertPermission(input.role, "vault:write", input.rolePermissions);

  if (
    !hasPermission(input.role, "vault:read_all", input.rolePermissions) &&
    !FINANCIAL_DOCUMENT_CATEGORIES.has(input.documentCategory)
  ) {
    throw new ForbiddenError(
      "Your current access level only allows uploading financial vouchers (receipts, expense invoices, and payout statements).",
    );
  }

  const maxMb = Number(process.env.VAULT_MAX_UPLOAD_MB) || 25;
  const maxBytes = BigInt(maxMb) * 1024n * 1024n;

  let effectiveStorageKey = input.storageKey;
  let effectiveFileSizeBytes = input.fileSizeBytes;
  let effectiveMimeType = input.mimeType;

  // When a storage provider supports server-side verification (e.g. ImageKit),
  // verify the uploaded object authoritatively and clean up any policy-violating upload.
  if (input.storage?.verifyUploadedFile) {
    const fileId = input.storageFileId?.trim();
    if (!fileId) {
      throw new Error("Storage file identifier is required to register document.");
    }
    const details = await input.storage.verifyUploadedFile(fileId);
    if (!details) {
      throw new Error("Uploaded file could not be verified in private storage.");
    }

    const cleanupAndThrow = async (msg: string): Promise<never> => {
      await input.storage?.deleteFile?.(details.fileId);
      throw new Error(msg);
    };

    if (!details.isPrivateFile) {
      await cleanupAndThrow(
        "Uploaded file must be stored privately. Public uploads are rejected.",
      );
    }

    try {
      effectiveStorageKey = validateVaultStorageKey(
        input.chamberId,
        details.filePath,
      );
    } catch {
      await cleanupAndThrow(
        "Storage key does not belong to this chamber's isolated folder.",
      );
    }

    const remoteSize = BigInt(Math.trunc(details.size));
    if (remoteSize <= 0n || remoteSize > maxBytes) {
      await cleanupAndThrow(
        `File size must be between 1 byte and ${maxMb} MB.`,
      );
    }
    effectiveFileSizeBytes = remoteSize;

    if (details.mime && !ALLOWED_VAULT_MIME_TYPES.has(details.mime)) {
      await cleanupAndThrow(
        "Unsupported file type. Only PDF, JPEG, PNG, and WebP documents are permitted.",
      );
    }
    if (details.mime) {
      effectiveMimeType = details.mime;
    }
  }

  if (effectiveFileSizeBytes <= 0n || effectiveFileSizeBytes > maxBytes) {
    throw new Error(
      `File size must be between 1 byte and ${maxMb} MB.`,
    );
  }
  if (!ALLOWED_VAULT_MIME_TYPES.has(effectiveMimeType)) {
    throw new Error(
      "Unsupported file type. Only PDF, JPEG, PNG, and WebP documents are permitted.",
    );
  }

  const normalizedKey = validateVaultStorageKey(
    input.chamberId,
    effectiveStorageKey,
  );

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
      mimeType: effectiveMimeType,
      fileSizeBytes: effectiveFileSizeBytes,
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
    rolePermissions?: ChamberRolePermissions | null;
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

  if (!canRoleReadCategory(input.role, doc.documentCategory, input.rolePermissions)) {
    throw new ForbiddenError(
      `Role ${input.role} is not permitted to access ${doc.documentCategory} documents.`,
    );
  }

  const safeKey = validateVaultStorageKey(input.chamberId, doc.storageKey);
  const storage = input.storage ?? getImageKitStorageProvider();
  const signedUrl = storage.getSignedDownloadUrl(safeKey);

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

export async function archiveDocument(
  tx: ChamberTx,
  input: {
    chamberId: string;
    actorUserId: string;
    role: ChamberRole;
    rolePermissions?: ChamberRolePermissions | null;
    documentId: string;
  },
) {
  assertPermission(input.role, "vault:write", input.rolePermissions);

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
    throw new Error("Document not found or already archived.");
  }

  if (!canRoleReadCategory(input.role, doc.documentCategory, input.rolePermissions)) {
    throw new ForbiddenError(
      `Role ${input.role} is not permitted to archive ${doc.documentCategory} documents.`,
    );
  }

  const [archived] = await tx
    .update(documents)
    .set({ archivedAt: new Date() })
    .where(
      and(
        eq(documents.id, doc.id),
        eq(documents.chamberId, input.chamberId),
      ),
    )
    .returning();

  await tx.insert(auditLogs).values({
    chamberId: input.chamberId,
    actorUserId: input.actorUserId,
    action: "DOCUMENT_ARCHIVED",
    targetTable: "documents",
    targetId: doc.id,
    metadata: {
      documentCategory: doc.documentCategory,
      fileName: doc.fileName,
    },
  });

  return archived;
}
