'use client'

import { useQuery, type OptionalRestArgsOrSkip } from 'convex/react'
import type { FunctionArgs, FunctionReference, FunctionReturnType } from 'convex/server'
import { useLayoutEffect, useState } from 'react'

/** Rows of the grid shown at first, and added by each "Load more". */
export const PAGE_ROWS = 5
/** Columns assumed when the grid can't be measured (no layout, e.g. in tests). */
const FALLBACK_COLUMNS = 4

type ListQuery = FunctionReference<'query', 'public', { limit?: number }, unknown[]>
type Item<Query extends ListQuery> = FunctionReturnType<Query>[number]

export interface ToolPages<T> {
  /** A ref callback for an element around the ToolGrid (and its skeleton): the grid's columns set the page size. */
  measureGrid: (element: HTMLDivElement | null) => void
  /** The tools to show, in whole rows; undefined while the first page loads. */
  tools: T[] | undefined
  /** More tools match than are shown. */
  hasMore: boolean
  /** More rows were asked for and haven't arrived; `tools` still holds the earlier ones. */
  loadingMore: boolean
  loadMore: () => void
}

/** How many columns the ToolGrid under `root` has, or null when there's none to measure. */
function countColumns(root: HTMLElement | null): number | null {
  const grid = root?.querySelector<HTMLElement>('[data-tool-grid]')
  if (!grid) return null
  const tracks = getComputedStyle(grid).gridTemplateColumns
  // 'none' (or nothing) when the grid isn't laid out: no stylesheet, as in jsdom.
  return tracks && tracks !== 'none' ? tracks.split(' ').filter(Boolean).length : null
}

/** The first `limit` tools and one more, or undefined while loading or when `limit` is null. */
function useList<Query extends ListQuery>(
  query: Query,
  args: Omit<FunctionArgs<Query>, 'limit'>,
  limit: number | null,
): Item<Query>[] | undefined {
  return useQuery(
    query,
    ...([limit === null ? 'skip' : { ...args, limit: limit + 1 }] as OptionalRestArgsOrSkip<Query>),
  ) as Item<Query>[] | undefined
}

/**
 * A tool list (`tools.listPublic` or `tools.list`) shown PAGE_ROWS rows of its grid at a
 * time, with "Load more" adding PAGE_ROWS more. Rows, not a fixed count, so the last row is
 * always full however many columns the screen gives the grid. The query asks for one tool
 * more than it shows, to know whether there are more. Changing `args` (the filters) starts
 * again from PAGE_ROWS rows; while more rows, or a resize's new count, load, the earlier
 * tools stay on screen. `skip` holds the query, as `useSignedInQuery` does.
 */
export function useToolPages<Query extends ListQuery>(
  query: Query,
  args: Omit<FunctionArgs<Query>, 'limit'>,
  { skip = false }: { skip?: boolean } = {},
): ToolPages<Item<Query>> {
  const [root, measureGrid] = useState<HTMLDivElement | null>(null)
  const [columns, setColumns] = useState<number | null>(null)
  useLayoutEffect(() => {
    // Keeps the last count while no grid is showing (an empty state, say).
    const measure = () => setColumns((last) => countColumns(root) ?? last ?? FALLBACK_COLUMNS)
    measure()
    if (!root || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    return () => observer.disconnect()
  }, [root])

  const key = JSON.stringify(args)
  const [paged, setPaged] = useState({ key, rows: PAGE_ROWS })
  // New filters start again from PAGE_ROWS rows, and so does coming back to earlier ones.
  if (paged.key !== key) setPaged({ key, rows: PAGE_ROWS })
  const rows = paged.key === key ? paged.rows : PAGE_ROWS
  const wanted = columns === null ? null : rows * columns

  // The limit last shown for these filters stays subscribed until the wanted one arrives, so
  // its tools stay on screen, live, meanwhile. Called first: tests read the last call.
  const [loaded, setLoaded] = useState<{ key: string; limit: number } | null>(null)
  const previous = loaded?.key === key && loaded.limit !== wanted ? loaded.limit : null
  const previousTools = useList(query, args, skip ? null : previous)
  const wantedTools = useList(query, args, skip ? null : wanted)
  if (wantedTools !== undefined && wanted !== null && (loaded?.key !== key || loaded.limit !== wanted)) {
    setLoaded({ key, limit: wanted })
  }

  const shown =
    wantedTools !== undefined && wanted !== null
      ? { limit: wanted, tools: wantedTools }
      : previousTools !== undefined && previous !== null
        ? { limit: previous, tools: previousTools }
        : null

  return {
    measureGrid,
    tools: shown?.tools.slice(0, shown.limit),
    hasMore: shown !== null && shown.tools.length > shown.limit,
    loadingMore: shown !== null && shown.limit !== wanted,
    loadMore: () => setPaged({ key, rows: rows + PAGE_ROWS }),
  }
}
