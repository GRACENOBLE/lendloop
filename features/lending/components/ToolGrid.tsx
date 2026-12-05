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
 * fits beside the dashboard sidebar and the category list alike. The signed-in grids run
 * full width, so from 64rem (about a 1440px screen with the sidebar open) they take a
 * fifth column.
 */
export function ToolGrid({ children, dense = false }: ToolGridProps) {
  return (
    <div className="@container">
      <div
        className={cn(
          'grid',
          dense
            ? 'grid-cols-2 gap-3 @xl:gap-4 @2xl:grid-cols-3 @4xl:grid-cols-4'
            : 'grid-cols-1 gap-6 @lg:grid-cols-2 @2xl:grid-cols-3 @4xl:grid-cols-4 @5xl:grid-cols-5',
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
          <div key={i} className="flex flex-col gap-2.5">
            <Skeleton className="aspect-square rounded-xl" />
            <div className="space-y-2 px-0.5">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          </div>
        ))}
      </ToolGrid>
    </div>
  )
}
