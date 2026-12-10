import { FolderLock, LockKeyOpen } from "@phosphor-icons/react/dist/ssr";
import { and, asc, count, desc, eq, inArray, isNull } from "drizzle-orm";
import Link from "next/link";
import { AccessDenied } from "@/components/ui/access-denied";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { withChamberContext } from "@/db";
import { documents, properties } from "@/db/schema";
import { formatDisplayDate } from "@/lib/dates";
import { formatDocumentCategory } from "@/lib/labels";
import { canAccessVault, hasPermission } from "@/lib/rbac";
import { requireChamberContext } from "@/lib/session";
import { ArchiveDocumentButton } from "@/modules/vault/archive-document-button";
import { FINANCIAL_DOCUMENT_CATEGORIES } from "@/modules/vault/service";
import { UploadDocumentSheetButton } from "@/modules/vault/upload-document-sheet";

const PAGE_SIZE = 50;

function formatBytes(bytes: bigint): string {
  const num = Number(bytes);
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

export default async function DocumentVaultPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; page?: string }>;
}) {
  const ctx = await requireChamberContext();
  if (!canAccessVault(ctx.permissions)) {
    return (
      <AccessDenied
        role={ctx.role}
        section="Documents"
        description="Private vault documents are restricted to roles with document access. Ask Principal Counsel to enable financial vouchers or full document access under Settings → Team & roles if you need it."
      />
    );
  }
  const { category: requestedCategory, page: requestedPage } = await searchParams;
  const page = Math.max(1, Number.parseInt(requestedPage || "1", 10) || 1);
  const offset = (page - 1) * PAGE_SIZE;

  const canReadAll = hasPermission(ctx.role, "vault:read_all", ctx.chamber.rolePermissions);
  const canWrite = hasPermission(ctx.role, "vault:write", ctx.chamber.rolePermissions);

  const { docs, totalCount, propertyOptions } = await withChamberContext(
    ctx.chamber.id,
    async (tx) => {
      const conditions = [
        eq(documents.chamberId, ctx.chamber.id),
        isNull(documents.archivedAt),
      ];

      if (!canReadAll) {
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

      const [docRows, [countRow], propRows] = await Promise.all([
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
          .limit(PAGE_SIZE)
          .offset(offset),
        tx
          .select({ total: count() })
          .from(documents)
          .where(and(...conditions)),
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

      return {
        docs: docRows,
        totalCount: countRow?.total ?? 0,
        propertyOptions: propRows,
      };
    },
  );

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  function buildVaultHref(nextPage: number): string {
    const params = new URLSearchParams();
    if (requestedCategory && requestedCategory !== "ALL") {
      params.set("category", requestedCategory);
    }
    if (nextPage > 1) params.set("page", String(nextPage));
    const qs = params.toString();
    return qs ? `/vault?${qs}` : "/vault";
  }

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
      <PageHeader
        title="Documents"
        subtitle={
          <>
            Private, encrypted storage for title deeds, tenancy agreements,
            served notices, and payment vouchers.
            {!canReadAll
              ? " Your current access level shows financial vouchers and statements."
              : ""}
          </>
        }
        actions={
          canWrite && propertyOptions.length > 0 ? (
            <UploadDocumentSheetButton
              properties={propertyOptions}
              canReadAll={canReadAll}
            />
          ) : undefined
        }
      />

      <div className="no-scrollbar -mx-4 flex items-center gap-1.5 overflow-x-auto px-4 pb-0.5 sm:mx-0 sm:flex-wrap sm:px-0">
        {filterChips.map((chip) => {
          const active = (requestedCategory || "ALL") === chip;
          return (
            <Link
              key={chip}
              href={chip === "ALL" ? "/vault" : `/vault?category=${chip}`}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? "bg-[var(--accent-chambers)] text-white"
                  : "border border-[var(--border-hairline)] bg-[var(--surface-ledger)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
              }`}
            >
              {chip === "ALL" ? "All documents" : formatDocumentCategory(chip)}
            </Link>
          );
        })}
      </div>

      {docs.length === 0 ? (
        <EmptyState
          icon={<FolderLock size={22} weight="regular" />}
          title="No documents vaulted yet"
          description="Upload signed tenancy agreements, title deeds, proofs of service, or expense invoices to store them securely with audited access."
        />
      ) : (
        <>
          {/* Mobile Grouped Inset List */}
          <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] md:hidden">
            {docs.map(({ doc, propertyTitle }) => (
              <div key={doc.id} className="px-4 py-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                      {doc.fileName}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                      {propertyTitle || "Unlinked"} ({formatBytes(doc.fileSizeBytes)})
                    </p>
                  </div>
                  <Badge tone="neutral">
                    {formatDocumentCategory(doc.documentCategory)}
                  </Badge>
                </div>
                <div className="mt-2.5 flex items-center justify-between text-xs">
                  <span className="tabular-nums text-[var(--ink-muted)]">
                    {formatDisplayDate(doc.createdAt.toISOString().slice(0, 10))}
                  </span>
                  <div className="flex items-center gap-3">
                    <a
                      href={`/api/vault/${doc.id}/download`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[var(--accent-chambers)]"
                    >
                      <LockKeyOpen size={14} weight="regular" />
                      View document
                    </a>
                    {canWrite ? (
                      <ArchiveDocumentButton
                        documentId={doc.id}
                        fileName={doc.fileName}
                      />
                    ) : null}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-canvas)] text-xs font-medium text-[var(--ink-secondary)]">
                  <th className="px-4 py-3">File name</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Property</th>
                  <th className="px-4 py-3 text-right">Size</th>
                  <th className="px-4 py-3 text-right">File</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {docs.map(({ doc, propertyTitle }) => (
                  <tr
                    key={doc.id}
                    className="transition-colors hover:bg-[var(--surface-canvas)]/70"
                  >
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-[var(--ink-primary)]">
                        {doc.fileName}
                      </p>
                      <p className="text-xs tabular-nums text-[var(--ink-muted)]">
                        Added{" "}
                        {formatDisplayDate(
                          doc.createdAt.toISOString().slice(0, 10),
                        )}{" "}
                        · Private &amp; encrypted
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge tone="neutral">
                        {formatDocumentCategory(doc.documentCategory)}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[var(--ink-secondary)]">
                      {doc.propertyId && propertyTitle ? (
                        <Link
                          href={`/properties/${doc.propertyId}`}
                          className="font-medium text-[var(--accent-chambers)] hover:underline"
                        >
                          {propertyTitle}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums text-xs text-[var(--ink-secondary)]">
                      {formatBytes(doc.fileSizeBytes)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center justify-end gap-2.5">
                        <a
                          href={`/api/vault/${doc.id}/download`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-chambers)] hover:underline"
                        >
                          <LockKeyOpen size={14} weight="regular" />
                          View document
                        </a>
                        {canWrite ? (
                          <ArchiveDocumentButton
                            documentId={doc.id}
                            fileName={doc.fileName}
                          />
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {totalCount > PAGE_SIZE ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] px-4 py-3 text-xs text-[var(--ink-secondary)]">
              <span className="tabular-nums">
                Showing {offset + 1}–{Math.min(offset + docs.length, totalCount)} of{" "}
                {totalCount} documents (Page {page} of {totalPages})
              </span>
              <div className="flex items-center gap-2">
                {page > 1 ? (
                  <Link
                    href={buildVaultHref(page - 1)}
                    className="inline-flex h-8 items-center rounded-lg border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 font-medium text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)]"
                  >
                    Previous
                  </Link>
                ) : null}
                {page < totalPages ? (
                  <Link
                    href={buildVaultHref(page + 1)}
                    className="inline-flex h-8 items-center rounded-lg border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 font-medium text-[var(--ink-primary)] hover:bg-[var(--surface-subtle)]"
                  >
                    Next
                  </Link>
                ) : null}
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
