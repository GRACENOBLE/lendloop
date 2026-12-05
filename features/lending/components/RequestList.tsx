import type { ReactNode } from 'react'
import { Skeleton } from '@/components/ui/skeleton'

export function RequestList({ children }: { children: ReactNode }) {
  return <ul className="divide-y overflow-hidden rounded-2xl border bg-card">{children}</ul>
}

export function RequestListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div data-testid="request-list-skeleton" aria-busy="true" className="divide-y rounded-2xl border bg-card">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-4 p-4">
          <Skeleton className="size-14 rounded-lg" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-3 w-1/4" />
          </div>
          <Skeleton className="h-5 w-16 rounded-full" />
        </div>
      ))}
    </div>
  )
}
