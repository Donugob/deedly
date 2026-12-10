export default function DashboardLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading chamber workspace"
      className="space-y-6"
    >
      {/* Header Skeleton */}
      <div className="flex flex-col justify-between gap-3 border-b border-[var(--border-hairline)] pb-5 sm:flex-row sm:items-end">
        <div className="space-y-2">
          <div className="deedly-skeleton h-7 w-48 rounded-md" />
          <div className="deedly-skeleton h-4 w-72 max-w-full rounded-md" />
        </div>
        <div className="flex gap-2">
          <div className="deedly-skeleton h-9 w-28 rounded-lg" />
          <div className="deedly-skeleton h-9 w-32 rounded-lg" />
        </div>
      </div>

      {/* KPI Strip Skeleton */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] p-4 shadow-[var(--shadow-card)]"
          >
            <div className="deedly-skeleton h-3.5 w-20 rounded" />
            <div className="deedly-skeleton mt-3 h-7 w-24 rounded" />
            <div className="deedly-skeleton mt-2 h-3 w-28 rounded" />
          </div>
        ))}
      </div>

      {/* Main Ledger Card Skeleton */}
      <div className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-ledger)] shadow-[var(--shadow-card)]">
        <div className="border-b border-[var(--border-hairline)] px-5 py-4">
          <div className="deedly-skeleton h-4 w-56 rounded" />
          <div className="deedly-skeleton mt-2 h-3 w-80 max-w-full rounded" />
        </div>
        <div className="divide-y divide-[var(--border-hairline)]">
          {[1, 2, 3, 4, 5].map((row) => (
            <div
              key={row}
              className="flex items-center justify-between gap-4 px-5 py-4"
            >
              <div className="space-y-2">
                <div className="deedly-skeleton h-4 w-44 rounded" />
                <div className="deedly-skeleton h-3 w-64 max-w-[65vw] rounded" />
              </div>
              <div className="deedly-skeleton h-6 w-20 rounded-full" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
