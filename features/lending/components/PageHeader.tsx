import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * A signed-in page's content area, inside the layout's card. Its sides match the top bar's
 * (px-4), so content lines up with the toggle and the search, and the top gap is small,
 * since the bar above already spaces it. Pages show no visible title: each starts with an
 * `sr-only` h1 for screen readers, then its content.
 */
export function PageContainer({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('mx-auto w-full max-w-6xl space-y-8 px-4 pt-2 pb-8 sm:pb-10', className)}>{children}</div>
}
