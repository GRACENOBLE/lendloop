'use client'

import type { ToolCategory } from '@/convex/tools'
import { usePathname, useRouter } from 'next/navigation'
import { showsCrumbs } from '@/components/layout/HeaderCrumbs'
import { cn } from '@/lib/utils'
import { useToolFilters } from '../hooks/useToolFilters'
import { CategoryFilter } from './CategoryFilter'
import { ToolSearchCombobox } from './ToolSearchCombobox'

const BOARD = '/tools'

/** The board's URL with a search or a category, for jumping there from another page. */
function boardHref({ q, category }: { q?: string; category?: ToolCategory }) {
  if (q) return `${BOARD}?q=${encodeURIComponent(q)}`
  if (category) return `${BOARD}?category=${category}`
  return BOARD
}

/**
 * The tool search (a combobox suggesting tools as you type, see ToolSearchCombobox) and
 * category filter in the signed-in top bar. On the board they
 * filter in place (`?q=` and `?category=`, each keeping the other); from any other page
 * they open the board with the search or the ticked category. It reads the URL, so
 * render it inside a Suspense boundary. Pages with a breadcrumb in the bar (see
 * HeaderCrumbs) don't show it.
 */
export function HeaderToolSearch({ className }: { className?: string }) {
  const pathname = usePathname()
  const router = useRouter()
  const { categories, setSearch, toggleCategory, clearCategories } = useToolFilters()
  const onBoard = pathname === BOARD
  if (showsCrumbs(pathname)) return null

  return (
    <div className={cn('flex w-full min-w-0 items-center gap-2', className)}>
      <ToolSearchCombobox
        // Shrinks to make room for the filter button beside it.
        className="min-w-0 flex-1"
        onSearch={(value) => {
          const q = value.trim()
          if (onBoard) void setSearch(q)
          else router.push(boardHref({ q }))
        }}
      />
      <CategoryFilter
        selected={categories}
        onToggle={(category) => {
          if (onBoard) void toggleCategory(category)
          else router.push(boardHref({ category }))
        }}
        onClear={() => void clearCategories()}
      />
    </div>
  )
}
