export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--surface-canvas)] px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-6">
          <p className="text-lg font-semibold tracking-tight text-[var(--accent-chambers)]">
            Deedly
          </p>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            Fiduciary property and tenancy workspace for legal chambers.
          </p>
        </div>
        <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-6">
          {children}
        </div>
      </div>
    </div>
  );
}
