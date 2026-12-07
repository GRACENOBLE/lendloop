'use client'

import { PackageOpenIcon, SearchRemoveIcon } from '@hugeicons/core-free-icons'
import { useConvexAuth } from 'convex/react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { api } from '@/convex/_generated/api'
import { useToolFilters } from '../hooks/useToolFilters'
import { useToolPages } from '../hooks/useToolPages'
import { CATEGORY_LABELS } from '../labels'
import { EmptyState } from './EmptyState'
import { LoadMoreButton } from './LoadMoreButton'
import { BookmarkButton } from './BookmarkButton'
import { ToolCard } from './ToolCard'
import { ToolGrid, ToolGridSkeleton } from './ToolGrid'

/** "garden", "garden or kitchen", "garden, kitchen or camping". */
const orList = new Intl.ListFormat('en', { type: 'disjunction' })

/**
 * Every tool for signed-in neighbors, filtered by `?category=` (any number) and `?q=` in
 * the URL, five rows at a time with "Load more". The search box and the category filter
 * are in the top bar (`HeaderToolSearch`); this reads the same URL. Like `useSignedInQuery`,
 * it holds the query until Convex has the Clerk token, so it never flashes an empty board.
 */
export function ToolBoard() {
  const { categories, search, args, setSearch, clearCategories } = useToolFilters()
  const { isLoading } = useConvexAuth()
  const { measureGrid, tools, hasMore, loadingMore, loadMore } = useToolPages(api.tools.list, args, {
    skip: isLoading,
  })
  const picked = categories.length ? orList.format(categories.map((c) => CATEGORY_LABELS[c].toLowerCase())) : null

  return (
    <div ref={measureGrid} className="space-y-6">
      {tools === undefined ? (
        <ToolGridSkeleton />
      ) : tools.length === 0 ? (
        <EmptyBoard search={search} picked={picked} setSearch={setSearch} clearCategories={clearCategories} />
      ) : (
        <>
          <ToolGrid>
            {tools.map((tool) => (
              <ToolCard
                key={tool._id}
                tool={tool}
                availability={tool.availability}
                isMine={tool.isMine}
                action={tool.isMine ? undefined : <BookmarkButton toolId={tool._id} toolName={tool.name} />}
              />
            ))}
          </ToolGrid>
          {hasMore && <LoadMoreButton loading={loadingMore} onClick={loadMore} />}
        </>
      )}
    </div>
  )
}

interface EmptyBoardProps {
  search: string
  /** The picked categories, as words ("garden or kitchen"); null when none are. */
  picked: string | null
  setSearch: (next: string) => unknown
  clearCategories: () => unknown
}

/** Why the board is empty: nothing matches the search, nothing in the categories, or nothing listed. */
function EmptyBoard({ search, picked, setSearch, clearCategories }: EmptyBoardProps) {
  return search ? (
      <EmptyState
        icon={SearchRemoveIcon}
        title={`No tools match “${search}”${picked ? ` in ${picked}` : ''}.`}
        description="Try another word, or list the tool yourself if you have one."
        action={
          <Button variant="outline" onClick={() => void setSearch('')}>
            Clear search
          </Button>
        }
      />
    ) : picked ? (
      <EmptyState
        icon={PackageOpenIcon}
        title={`No ${picked} tools yet.`}
        description="Try other categories, or lend something you rarely use."
        action={
          <Button variant="outline" onClick={() => void clearCategories()}>
            Clear filters
          </Button>
        }
      />
    ) : (
      <EmptyState
        icon={PackageOpenIcon}
        title="No tools listed yet — be the first."
        description="Lend something you rarely use and help a neighbor out."
        action={
          <Button asChild>
            <Link href="/listings/new">List a tool</Link>
          </Button>
        }
      />
  )
}
