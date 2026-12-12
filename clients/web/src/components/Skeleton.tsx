import type { CSSProperties } from 'react'

export function SkeletonBlock({
  className = '',
  style,
}: {
  className?: string
  style?: CSSProperties
}) {
  return <div aria-hidden="true" className={`skeleton-shimmer rounded-xl ${className}`} style={style} />
}

/** Full-page skeleton shown during route code-splitting or initial view hydration (replaces blank screen / raw spinners). */
export function PageSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-busy="true" aria-label="Loading">
      {/* Header card skeleton */}
      <div className="bento-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2">
            <SkeletonBlock className="h-5 w-44" />
            <SkeletonBlock className="h-3.5 w-64 max-w-[75vw]" />
          </div>
          <div className="flex gap-2">
            <SkeletonBlock className="h-9 w-24 rounded-xl" />
            <SkeletonBlock className="h-9 w-28 rounded-xl" />
          </div>
        </div>
      </div>

      {/* KPI row skeleton */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[0, 1, 2, 3].map((idx) => (
          <div key={idx} className="bento-card space-y-2.5 p-4">
            <SkeletonBlock className="h-3 w-20" />
            <SkeletonBlock className="h-7 w-24" />
            <SkeletonBlock className="h-2.5 w-28" />
          </div>
        ))}
      </div>

      {/* Main content rows skeleton */}
      <div className="bento-card space-y-3 p-5">
        <SkeletonBlock className="h-4 w-36" />
        {[0, 1, 2, 3, 4].map((row) => (
          <div key={row} className="flex items-center justify-between gap-3 py-1.5">
            <SkeletonBlock className="h-4 w-1/4" />
            <SkeletonBlock className="h-4 w-1/3" />
            <SkeletonBlock className="h-4 w-1/5" />
            <SkeletonBlock className="h-6 w-16 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  )
}

/** Executive Dashboard Bento skeleton matching the exact grid layout so there is zero layout shift (CLS = 0). */
export function DashboardSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-busy="true" aria-label="Loading dashboard">
      <div className="bento-hero p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <SkeletonBlock className="h-12 w-12 rounded-2xl" />
            <div className="space-y-2">
              <SkeletonBlock className="h-5 w-48" />
              <SkeletonBlock className="h-3 w-64 max-w-[65vw]" />
            </div>
          </div>
          <SkeletonBlock className="h-10 w-36 rounded-xl" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="bento-card space-y-3 p-4">
            <div className="flex items-center justify-between">
              <SkeletonBlock className="h-3 w-24" />
              <SkeletonBlock className="h-8 w-8 rounded-xl" />
            </div>
            <SkeletonBlock className="h-7 w-28" />
            <SkeletonBlock className="h-8 w-full rounded-lg" />
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="bento-card space-y-3 p-5 lg:col-span-8">
          <SkeletonBlock className="h-4 w-44" />
          <SkeletonBlock className="h-56 w-full rounded-2xl" />
        </div>
        <div className="bento-card space-y-3 p-5 lg:col-span-4">
          <SkeletonBlock className="h-4 w-36" />
          <SkeletonBlock className="h-56 w-full rounded-2xl" />
        </div>
      </div>
    </div>
  )
}

/** Table/list rows skeleton for Cases, Invoices, Doctors, Remakes, Notifications, Inventory. */
export function ListRowsSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-2.5 py-2" role="status" aria-busy="true" aria-label="Loading rows">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5"
          style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface-2)' }}
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <SkeletonBlock className="h-9 w-9 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <SkeletonBlock className="h-3.5 w-40 max-w-full" />
              <SkeletonBlock className="h-2.5 w-56 max-w-full" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <SkeletonBlock className="h-6 w-20 rounded-full" />
            <SkeletonBlock className="h-6 w-14 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  )
}

/** Responsive card grid skeleton for Kanban columns, Doctor Portal cards, and Department cards. */
export function CardGridSkeleton({ count = 6, colsClass = 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3' }: { count?: number; colsClass?: string }) {
  return (
    <div className={`grid gap-3 ${colsClass}`} role="status" aria-busy="true" aria-label="Loading cards">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="bento-card space-y-3 p-4">
          <div className="flex items-center justify-between gap-2">
            <SkeletonBlock className="h-4 w-28" />
            <SkeletonBlock className="h-5 w-16 rounded-full" />
          </div>
          <SkeletonBlock className="h-3.5 w-3/4" />
          <SkeletonBlock className="h-3 w-1/2" />
          <SkeletonBlock className="h-2 w-full rounded-full" />
        </div>
      ))}
    </div>
  )
}
