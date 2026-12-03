import "dotenv/config";
import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDirectClient } from "@/db/direct";
import {
  auditLogs,
  chamberMemberships,
  chambers,
  clients,
  properties,
  users,
} from "@/db/schema";
import { ForbiddenError } from "@/lib/rbac";
import { ImageKitStorageProvider } from "@/lib/storage/imagekit";
import {
  addChamberMember,
  setMemberActiveStatus,
  updateMemberRole,
} from "@/modules/team/service";
import {
  authorizeDocumentDownload,
  confirmDocumentUpload,
} from "@/modules/vault/service";

const TEST_ADMIN_URL =
  process.env.DATABASE_TEST_URL ||
  "postgresql://postgres:deedly_test_pw@localhost:5433/deedly_test";
const TEST_APP_URL =
  "postgresql://deedly_app:deedly_app_test_pw@localhost:5433/deedly_test";

describe("Sprint 4 private document vault & team RBAC management (deedly_app RLS)", () => {
  const admin = createDirectClient(TEST_ADMIN_URL);
  const app = createDirectClient(TEST_APP_URL);

  let principalId: string;
  let principalMembershipId: string;
  let accountantId: string;
  let clerkId: string;
  let chamberId: string;
  let propertyId: string;
  let titleDeedDocId: string;
  let invoiceDocId: string;

  async function withTestChamber<T>(
    cid: string,
    fn: (tx: Parameters<Parameters<typeof app.db.transaction>[0]>[0]) => Promise<T>,
  ): Promise<T> {
    return app.db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT set_config('app.current_chamber_id', ${cid}, true)`,
      );
      return fn(tx);
    });
  }

  beforeAll(async () => {
    const suffix = crypto.randomUUID().slice(0, 8);
    const [p] = await admin.db
      .insert(users)
      .values({
        fullName: "Principal Vault Counsel",
        email: `vault-principal-${suffix}@deedly.local`,
      })
      .returning();
    principalId = p.id;

    const [a] = await admin.db
      .insert(users)
      .values({
        fullName: "Accountant User",
        email: `vault-acct-${suffix}@deedly.local`,
      })
      .returning();
    accountantId = a.id;

    const [ck] = await admin.db
      .insert(users)
      .values({
        fullName: "Clerk User",
        email: `vault-clerk-${suffix}@deedly.local`,
      })
      .returning();
    clerkId = ck.id;

    const [ch] = await admin.db
      .insert(chambers)
      .values({
        name: `Vault Chambers ${suffix}`,
        slug: `vault-chambers-${suffix}`,
        email: `vault-${suffix}@deedly.local`,
      })
      .returning();
    chamberId = ch.id;

    const [pm] = await admin.db
      .insert(chamberMemberships)
      .values([
        { chamberId, userId: principalId, role: "PRINCIPAL", isActive: true },
        { chamberId, userId: accountantId, role: "ACCOUNTANT", isActive: true },
        { chamberId, userId: clerkId, role: "CLERK", isActive: true },
      ])
      .returning();
    principalMembershipId = pm.id;

    await withTestChamber(chamberId, async (tx) => {
      const [cl] = await tx
        .insert(clients)
        .values({
          chamberId,
          clientType: "INDIVIDUAL",
          fullName: "Madam Folake",
          phone: "+2348023334444",
        })
        .returning();

      const [prop] = await tx
        .insert(properties)
        .values({
          chamberId,
          clientId: cl.id,
          title: "Folake Court",
          propertyType: "BLOCK_OF_FLATS",
          addressLine: "22 Awolowo Rd, Ikoyi",
          city: "Lagos",
          state: "Lagos",
        })
        .returning();
      propertyId = prop.id;
    });
  });

  afterAll(async () => {
    await app.client.end();
    await admin.client.end();
  });

  it("generates ImageKit auth params & 90s signed URLs and enforces vault folder & RBAC category isolation", async () => {
    const provider = new ImageKitStorageProvider();
    if (provider.isConfigured()) {
      const auth = provider.getUploadAuthParams(chamberId);
      expect(auth.token).toBeTruthy();
      expect(auth.signature).toBeTruthy();
      expect(auth.folder).toBe(`/deedly/${chamberId}`);

      const signed = provider.getSignedDownloadUrl(
        `/deedly/${chamberId}/deed.pdf`,
        90,
      );
      expect(signed).toContain("ik-s=");
      expect(signed).toContain("ik-t=");
    }

    // Reject cross-chamber storage key traversal
    await expect(
      withTestChamber(chamberId, (tx) =>
        confirmDocumentUpload(tx, {
          chamberId,
          actorUserId: clerkId,
          role: "CLERK",
          documentCategory: "TITLE_DEED",
          fileName: "hijack.pdf",
          storageKey: "/deedly/other-chamber-id/hijack.pdf",
          mimeType: "application/pdf",
          fileSizeBytes: 1024n,
          propertyId,
        }),
      ),
    ).rejects.toThrow("isolated folder");

    // Upload TITLE_DEED and EXPENSE_INVOICE
    const deed = await withTestChamber(chamberId, (tx) =>
      confirmDocumentUpload(tx, {
        chamberId,
        actorUserId: clerkId,
        role: "CLERK",
        documentCategory: "TITLE_DEED",
        fileName: "c-of-o-ikoyi.pdf",
        storageKey: `/deedly/${chamberId}/c-of-o-ikoyi.pdf`,
        mimeType: "application/pdf",
        fileSizeBytes: 250_000n,
        propertyId,
      }),
    );
    titleDeedDocId = deed.id;

    const invoice = await withTestChamber(chamberId, (tx) =>
      confirmDocumentUpload(tx, {
        chamberId,
        actorUserId: principalId,
        role: "PRINCIPAL",
        documentCategory: "EXPENSE_INVOICE",
        fileName: "plumbing-invoice.pdf",
        storageKey: `/deedly/${chamberId}/plumbing-invoice.pdf`,
        mimeType: "application/pdf",
        fileSizeBytes: 80_000n,
        propertyId,
      }),
    );
    invoiceDocId = invoice.id;

    const mockStorage = {
      providerName: "mock",
      isConfigured: () => true,
      getUploadAuthParams: () => ({
        token: "t",
        expire: 999999,
        signature: "sig",
        publicKey: "pk",
        urlEndpoint: "https://ik.imagekit.io/test",
        folder: `/deedly/${chamberId}`,
        uploadUrl: "https://upload.imagekit.io/api/v1/files/upload",
      }),
      getSignedDownloadUrl: (key: string) =>
        `https://ik.imagekit.io/test${key}?ik-t=999999&ik-s=signedhash`,
    };

    // ACCOUNTANT blocked from reading TITLE_DEED
    await expect(
      withTestChamber(chamberId, (tx) =>
        authorizeDocumentDownload(tx, {
          chamberId,
          actorUserId: accountantId,
          role: "ACCOUNTANT",
          documentId: titleDeedDocId,
          storage: mockStorage,
        }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);

    // ACCOUNTANT allowed to read EXPENSE_INVOICE + writes DOCUMENT_ACCESSED audit log
    const dl = await withTestChamber(chamberId, (tx) =>
      authorizeDocumentDownload(tx, {
        chamberId,
        actorUserId: accountantId,
        role: "ACCOUNTANT",
        documentId: invoiceDocId,
        storage: mockStorage,
      }),
    );
    expect(dl.signedUrl).toContain("ik-s=signedhash");

    const accessLogs = await withTestChamber(chamberId, (tx) =>
      tx
        .select()
        .from(auditLogs)
        .where(
          and(
            eq(auditLogs.chamberId, chamberId),
            eq(auditLogs.action, "DOCUMENT_ACCESSED"),
            eq(auditLogs.targetId, invoiceDocId),
          ),
        ),
    );
    expect(accessLogs).toHaveLength(1);
  });

  it("enforces PRINCIPAL-only team management and last-PRINCIPAL deactivation guard", async () => {
    const deps = {
      dbClient: app.db,
      withChamber: withTestChamber,
      sendEmail: async () => ({ sent: true, id: "mock-invite" }),
    };

    // CLERK cannot add team members
    await expect(
      addChamberMember(
        {
          chamberId,
          actorUserId: clerkId,
          actorRole: "CLERK",
          fullName: "Unauthorized Add",
          email: `unauth-${crypto.randomUUID().slice(0, 6)}@deedly.local`,
          role: "ASSOCIATE",
        },
        deps,
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);

    // Last-PRINCIPAL guard blocks deactivating or downgrading the sole active PRINCIPAL
    await expect(
      setMemberActiveStatus(
        {
          chamberId,
          actorUserId: principalId,
          actorRole: "PRINCIPAL",
          membershipId: principalMembershipId,
          isActive: false,
        },
        deps,
      ),
    ).rejects.toThrow("last active Principal");

    await expect(
      updateMemberRole(
        {
          chamberId,
          actorUserId: principalId,
          actorRole: "PRINCIPAL",
          membershipId: principalMembershipId,
          newRole: "ASSOCIATE",
        },
        deps,
      ),
    ).rejects.toThrow("last active Principal");

    // Add a second PRINCIPAL -> now downgrading the first PRINCIPAL succeeds
    const secondPrincipal = await addChamberMember(
      {
        chamberId,
        actorUserId: principalId,
        actorRole: "PRINCIPAL",
        fullName: "Co-Managing Partner",
        email: `copartner-${crypto.randomUUID().slice(0, 8)}@deedly.local`,
        role: "PRINCIPAL",
      },
      deps,
    );
    expect(secondPrincipal.membership.role).toBe("PRINCIPAL");

    const downgraded = await updateMemberRole(
      {
        chamberId,
        actorUserId: principalId,
        actorRole: "PRINCIPAL",
        membershipId: principalMembershipId,
        newRole: "ASSOCIATE",
      },
      deps,
    );
    expect(downgraded.role).toBe("ASSOCIATE");
  });
});
