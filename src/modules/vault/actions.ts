"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { withChamberContext } from "@/db";
import { requireChamberContext } from "@/lib/session";
import { getImageKitStorageProvider } from "@/lib/storage";
import {
  archiveDocument,
  confirmDocumentUpload,
  DOCUMENT_CATEGORIES,
} from "./service";

export type VaultActionResult =
  | { ok: true; documentId: string }
  | { ok: false; error: string };

const confirmSchema = z.object({
  documentCategory: z.enum(DOCUMENT_CATEGORIES),
  fileName: z.string().trim().min(1).max(255),
  storageKey: z.string().trim().min(1),
  storageFileId: z.string().trim().optional().nullable(),
  sha256Checksum: z
    .string()
    .regex(/^[a-f0-9]{64}$/i)
    .optional()
    .nullable(),
  mimeType: z.string().trim().min(1).max(100),
  fileSizeBytes: z.number().int().positive(),
  clientId: z.string().uuid().optional().nullable(),
  propertyId: z.string().uuid().optional().nullable(),
  unitId: z.string().uuid().optional().nullable(),
  tenancyId: z.string().uuid().optional().nullable(),
  ledgerEntryId: z.string().uuid().optional().nullable(),
  statutoryNoticeId: z.string().uuid().optional().nullable(),
  remittanceId: z.string().uuid().optional().nullable(),
});

export async function confirmDocumentUploadAction(
  payload: z.infer<typeof confirmSchema>,
): Promise<VaultActionResult> {
  const ctx = await requireChamberContext();
  const parsed = confirmSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid document metadata.",
    };
  }

  try {
    const imageKit = getImageKitStorageProvider();
    const doc = await withChamberContext(ctx.chamber.id, (tx) =>
      confirmDocumentUpload(tx, {
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        role: ctx.role,
        rolePermissions: ctx.chamber.rolePermissions,
        documentCategory: parsed.data.documentCategory,
        fileName: parsed.data.fileName,
        storageKey: parsed.data.storageKey,
        storageFileId: parsed.data.storageFileId ?? null,
        sha256Checksum: parsed.data.sha256Checksum ?? null,
        mimeType: parsed.data.mimeType,
        fileSizeBytes: BigInt(parsed.data.fileSizeBytes),
        clientId: parsed.data.clientId ?? null,
        propertyId: parsed.data.propertyId ?? null,
        unitId: parsed.data.unitId ?? null,
        tenancyId: parsed.data.tenancyId ?? null,
        ledgerEntryId: parsed.data.ledgerEntryId ?? null,
        statutoryNoticeId: parsed.data.statutoryNoticeId ?? null,
        remittanceId: parsed.data.remittanceId ?? null,
        storage: imageKit.isConfigured() ? imageKit : undefined,
      }),
    );

    revalidatePath("/vault");
    if (parsed.data.propertyId) {
      revalidatePath(`/properties/${parsed.data.propertyId}`);
    }
    if (parsed.data.tenancyId) {
      revalidatePath(`/tenancies/${parsed.data.tenancyId}`);
    }
    return { ok: true, documentId: doc.id };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Unable to register document.",
    };
  }
}

export async function archiveDocumentAction(
  documentId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await requireChamberContext();
  if (!z.string().uuid().safeParse(documentId).success) {
    return { ok: false, error: "Invalid document ID." };
  }

  try {
    const doc = await withChamberContext(ctx.chamber.id, (tx) =>
      archiveDocument(tx, {
        chamberId: ctx.chamber.id,
        actorUserId: ctx.user.id,
        role: ctx.role,
        rolePermissions: ctx.chamber.rolePermissions,
        documentId,
      }),
    );

    revalidatePath("/vault");
    if (doc.propertyId) {
      revalidatePath(`/properties/${doc.propertyId}`);
    }
    if (doc.tenancyId) {
      revalidatePath(`/tenancies/${doc.tenancyId}`);
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Unable to archive document.",
    };
  }
}
