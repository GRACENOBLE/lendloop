'use client'

import { usePathname, useRouter } from 'next/navigation'
import { useToolFilters } from '../hooks/useToolFilters'
import { ToolSearch } from './ToolSearch'

const BOARD = '/tools'

/**
 * The tool search in the signed-in top bar. On the board it filters in place (`?q=`,
 * keeping `?category=`); from any other page it opens the board with the results.
 * It reads the URL, so render it inside a Suspense boundary.
 */
export function HeaderToolSearch({ className }: { className?: string }) {
  const pathname = usePathname()
  const router = useRouter()
  const { setSearch } = useToolFilters()

  return (
    <ToolSearch
      compact
      className={className}
      onSearch={(value) => {
        const query = value.trim()
        if (pathname === BOARD) void setSearch(query)
        else router.push(query ? `${BOARD}?q=${encodeURIComponent(query)}` : BOARD)
      }}
    />
  )
}
