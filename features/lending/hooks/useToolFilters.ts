'use client'

import { parseAsString, parseAsStringLiteral, useQueryStates } from 'nuqs'
import type { ToolCategory } from '@/convex/tools'
import { CATEGORIES } from '../labels'

const filterParsers = {
  // Unknown values in the URL parse to null, so they show every category.
  category: parseAsStringLiteral(CATEGORIES),
  q: parseAsString.withDefault(''),
}

/**
 * The tool list's category and search, kept in the URL as `?category=` and `?q=` so a
 * filtered view can be shared and survives the sign-in redirect. `args` is ready to pass
 * to `tools.listPublic` or `tools.list`.
 */
export function useToolFilters() {
  const [{ category, q }, setFilters] = useQueryStates(filterParsers)
  const search = q.trim()

  return {
    category,
    search,
    args: { ...(category ? { category } : {}), ...(search ? { search } : {}) },
    setCategory: (next: ToolCategory | null) => setFilters({ category: next }),
    setSearch: (next: string) => setFilters({ q: next.trim() || null }),
  }
}
