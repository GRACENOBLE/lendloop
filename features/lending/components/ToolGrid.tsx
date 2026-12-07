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
 * fits beside the dashboard sidebar and the category list alike. The fifth column of the
 * signed-in grids follows the screen instead: from a 1720px-wide window (a 1920px monitor;
 * not a 1600px-wide laptop, whose grid with the sidebar folded is wider than a monitor's
 * with it open, so the grid's width can't tell them apart), and only once four fit.
 * `data-tool-grid` lets `useToolPages` count the columns, to load whole rows.
 */
export function ToolGrid({ children, dense = false }: ToolGridProps) {
  return (
    <div className="@container">
      <div
        data-tool-grid
        className={cn(
          'grid',
          dense
            ? 'grid-cols-2 gap-3 @xl:gap-4 @2xl:grid-cols-3 @4xl:grid-cols-4'
            : 'grid-cols-1 gap-6 @lg:grid-cols-2 @2xl:grid-cols-3 @4xl:grid-cols-4 min-[1720px]:@4xl:grid-cols-5',
        )}
      >
        {children}
      </div>
    </div>
  )
}

interface ToolGridSkeletonProps {
  count?: number
  dense?: boolean
  /** Whether the cards have a Save button at the end of the name's row. Not on my listings. */
  action?: boolean
}

/** Placeholder cards shaped like ToolCard: the square photo, then the name's row. */
export function ToolGridSkeleton({ count = 8, dense = false, action = true }: ToolGridSkeletonProps) {
  return (
    <div data-testid="tool-grid-skeleton" aria-busy="true" aria-label="Loading tools">
      <ToolGrid dense={dense}>
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="flex flex-col gap-2.5">
            <Skeleton className="aspect-square rounded-xl" />
            <div className="px-0.5">
              <div data-part="title-row" className="flex items-center justify-between gap-2">
                <Skeleton className="h-4 w-2/3" />
                {action && <Skeleton className="size-5 shrink-0 rounded-sm" />}
              </div>
            </div>
          </div>
        ))}
      </ToolGrid>
    </div>
  )
}
