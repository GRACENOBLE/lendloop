import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * A signed-in page's content area, inside the layout's card. Its sides match the top bar's
 * (px-4), so content lines up with the toggle and the search, and the top gap is small,
 * since the bar above already spaces it. Pages show no visible title: each starts with an
 * `sr-only` h1 for screen readers, then its content.
 *
 * `fill` makes it a flex column as tall as the space under the top bar, so an EmptyState
 * grows to fill it, its dashed border reaching the bottom. Pages that can show one pass it.
 */
export function PageContainer({
  children,
  className,
  fill = false,
}: {
  children: ReactNode
  className?: string
  fill?: boolean
}) {
  return (
    <div
      className={cn(
        'mx-auto w-full max-w-6xl space-y-8 px-4 pt-2',
        // Filling, the bottom gap matches the sides, so an EmptyState's box sits evenly.
        fill ? 'flex flex-1 flex-col pb-4' : 'pb-8 sm:pb-10',
        className,
      )}
    >
      {children}
    </div>
  )
}
