'use client'

import { parseAsArrayOf, parseAsString, parseAsStringLiteral, useQueryStates } from 'nuqs'
import type { ToolCategory } from '@/convex/tools'
import { CATEGORIES } from '../labels'

const filterParsers = {
  // Comma-separated (`?category=garden,kitchen`); unknown values are dropped, so they
  // don't narrow anything. A single `?category=garden` reads as one category.
  category: parseAsArrayOf(parseAsStringLiteral(CATEGORIES)).withDefault([]),
  q: parseAsString.withDefault(''),
}

/** In the category list's order, without repeats, so the URL reads the same whatever the click order. */
function ordered(categories: readonly ToolCategory[]) {
  return CATEGORIES.filter((category) => categories.includes(category))
}

/**
 * The tool list's categories and search, kept in the URL as `?category=` and `?q=` so a
 * filtered view can be shared and survives the sign-in redirect. `args` is ready to pass
 * to `tools.listPublic` or `tools.list`; `filterCount` is how many categories are picked.
 * `category` and `setCategory` are for lists that pick one (the home page's).
 */
export function useToolFilters() {
  const [{ category: picked, q }, setFilters] = useQueryStates(filterParsers)
  const categories = ordered(picked)
  const search = q.trim()
  const setCategories = (next: readonly ToolCategory[]) => {
    const list = ordered(next)
    return setFilters({ category: list.length ? list : null })
  }

  return {
    categories,
    category: categories.length === 1 ? categories[0] : null,
    filterCount: categories.length,
    search,
    args: {
      ...(categories.length ? { categories } : {}),
      ...(search ? { search } : {}),
    },
    setCategory: (next: ToolCategory | null) => setCategories(next ? [next] : []),
    toggleCategory: (category: ToolCategory) =>
      setCategories(
        categories.includes(category) ? categories.filter((c) => c !== category) : [...categories, category],
      ),
    clearCategories: () => setCategories([]),
    setSearch: (next: string) => setFilters({ q: next.trim() || null }),
  }
}
