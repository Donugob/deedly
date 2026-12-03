import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { withChamberContext } from "@/db";
import { documents, properties } from "@/db/schema";
import { hasPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { FINANCIAL_DOCUMENT_CATEGORIES } from "@/modules/vault/service";
import { VaultUploader } from "@/modules/vault/vault-uploader";

function formatBytes(bytes: bigint): string {
  const num = Number(bytes);
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

export default async function DocumentVaultPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const ctx = await requireChamberContext();
  const { category: requestedCategory } = await searchParams;

  const canReadAll = hasPermission(ctx.role, "vault:read_all");
  const canWrite = hasPermission(ctx.role, "vault:write");

  const { docs, propertyOptions } = await withChamberContext(
    ctx.chamber.id,
    async (tx) => {
      const conditions = [
        eq(documents.chamberId, ctx.chamber.id),
        isNull(documents.archivedAt),
      ];

      if (!canReadAll) {
        // ACCOUNTANT: strictly restricted to financial categories
        conditions.push(
          inArray(
            documents.documentCategory,
            Array.from(FINANCIAL_DOCUMENT_CATEGORIES),
          ),
        );
      }

      if (requestedCategory && requestedCategory !== "ALL") {
        if (
          canReadAll ||
          FINANCIAL_DOCUMENT_CATEGORIES.has(requestedCategory)
        ) {
          conditions.push(eq(documents.documentCategory, requestedCategory));
        }
      }

      const [docRows, propRows] = await Promise.all([
        tx
          .select({
            doc: documents,
            propertyTitle: properties.title,
          })
          .from(documents)
          .leftJoin(
            properties,
            and(
              eq(properties.id, documents.propertyId),
              eq(properties.chamberId, documents.chamberId),
            ),
          )
          .where(and(...conditions))
          .orderBy(desc(documents.createdAt))
          .limit(100),
        tx
          .select({ id: properties.id, title: properties.title })
          .from(properties)
          .where(
            and(
              eq(properties.chamberId, ctx.chamber.id),
              isNull(properties.archivedAt),
            ),
          )
          .orderBy(asc(properties.title)),
      ]);

      return { docs: docRows, propertyOptions: propRows };
    },
  );

  const filterChips = canReadAll
    ? [
        "ALL",
        "TITLE_DEED",
        "TENANCY_AGREEMENT",
        "QUIT_NOTICE",
        "PROOF_OF_SERVICE",
        "PAYMENT_RECEIPT",
        "EXPENSE_INVOICE",
        "REMITTANCE_STATEMENT",
      ]
    : ["ALL", "PAYMENT_RECEIPT", "EXPENSE_INVOICE", "REMITTANCE_STATEMENT"];

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border-hairline)] pb-4">
        <h1 className="text-xl font-semibold tracking-tight text-[var(--ink-primary)]">
          Private document vault
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-secondary)]">
          Isolated private storage for title deeds, tenancy agreements, served
          notices, and financial vouchers. All downloads use 90-second signed
          URLs and are permanently audited.
          {!canReadAll
            ? " Your Accountant role is scoped strictly to financial vouchers and statements."
            : ""}
        </p>
      </div>

      {canWrite && propertyOptions.length > 0 ? (
        <section className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-5">
          <h2 className="mb-3 text-sm font-semibold text-[var(--ink-primary)]">
            Upload private instrument
          </h2>
          <VaultUploader properties={propertyOptions} />
        </section>
      ) : null}

      <div className="flex flex-wrap gap-1.5">
        {filterChips.map((chip) => {
          const active = (requestedCategory || "ALL") === chip;
          return (
            <Link
              key={chip}
              href={chip === "ALL" ? "/vault" : `/vault?category=${chip}`}
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                active
                  ? "bg-[var(--accent-chambers)] text-white"
                  : "border border-[var(--border-hairline)] bg-[var(--surface-ledger)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              {chip === "ALL" ? "All documents" : chip.replaceAll("_", " ")}
            </Link>
          );
        })}
      </div>

      {docs.length === 0 ? (
        <EmptyState
          title="No documents vaulted yet"
          description="Upload signed tenancy agreements, title deeds, proofs of service, or expense invoices to store them securely with audited access."
        />
      ) : (
        <div className="overflow-x-auto rounded-md border border-[var(--border-hairline)] bg-[var(--surface-ledger)]">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-xs font-medium text-[var(--ink-secondary)]">
                <th className="px-4 py-2.5">File name</th>
                <th className="px-4 py-2.5">Category</th>
                <th className="px-4 py-2.5">Property</th>
                <th className="px-4 py-2.5 text-right">Size</th>
                <th className="px-4 py-2.5 text-right">Signed access</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {docs.map(({ doc, propertyTitle }) => (
                <tr key={doc.id}>
                  <td className="px-4 py-2.5">
                    <p className="font-medium text-[var(--ink-primary)]">
                      {doc.fileName}
                    </p>
                    <p className="text-[11px] tabular-nums text-[var(--ink-muted)]">
                      Uploaded {doc.createdAt.toISOString().slice(0, 10)}
                      {doc.sha256Checksum
                        ? ` · SHA-256 ${doc.sha256Checksum.slice(0, 10)}...`
                        : ""}
                    </p>
                  </td>
                  <td className="px-4 py-2.5">
                    <Badge tone="neutral">
                      {doc.documentCategory.replaceAll("_", " ")}
                    </Badge>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-[var(--ink-secondary)]">
                    {doc.propertyId && propertyTitle ? (
                      <Link
                        href={`/properties/${doc.propertyId}`}
                        className="text-[var(--accent-chambers)] hover:underline"
                      >
                        {propertyTitle}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-xs text-[var(--ink-secondary)]">
                    {formatBytes(doc.fileSizeBytes)}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <a
                      href={`/api/vault/${doc.id}/download`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-medium text-[var(--accent-chambers)] hover:underline"
                    >
                      Open (90s URL)
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
