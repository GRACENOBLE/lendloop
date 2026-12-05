import type { ReactNode } from 'react'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

interface ToolGridProps {
  children: ReactNode
  /** Two columns on phones, for photo-led browsing next to the category list. */
  dense?: boolean
}

/**
 * Columns follow the grid's own width (container queries), not the viewport's, so the grid
 * fits beside the dashboard sidebar and the category list alike.
 */
export function ToolGrid({ children, dense = false }: ToolGridProps) {
  return (
    <div className="@container">
      <div
        className={cn(
          'grid',
          dense
            ? 'grid-cols-2 gap-3 @xl:gap-4 @2xl:grid-cols-3 @4xl:grid-cols-4'
            : 'grid-cols-1 gap-6 @lg:grid-cols-2 @2xl:grid-cols-3 @4xl:grid-cols-4',
        )}
      >
        {children}
      </div>
    </div>
  )
}

export function ToolGridSkeleton({ count = 8, dense = false }: { count?: number; dense?: boolean }) {
  return (
    <div data-testid="tool-grid-skeleton" aria-busy="true" aria-label="Loading tools">
      <ToolGrid dense={dense}>
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="overflow-hidden rounded-xl border bg-card">
            <Skeleton className="aspect-[4/3] rounded-none" />
            <div className="space-y-2 p-3 sm:p-4">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          </div>
        ))}
      </ToolGrid>
    </div>
  )
}
