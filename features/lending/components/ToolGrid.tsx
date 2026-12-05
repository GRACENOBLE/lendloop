import type { ReactNode } from 'react'
import { Skeleton } from '@/components/ui/skeleton'

export function ToolGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{children}</div>
}

export function ToolGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div data-testid="tool-grid-skeleton" aria-busy="true" aria-label="Loading tools">
      <ToolGrid>
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="overflow-hidden rounded-xl border bg-card">
            <Skeleton className="aspect-[4/3] rounded-none" />
            <div className="space-y-2 p-4">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          </div>
        ))}
      </ToolGrid>
    </div>
  )
}
