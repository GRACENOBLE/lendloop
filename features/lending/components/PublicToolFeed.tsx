'use client'

import { useQuery } from 'convex/react'
import { PackageOpenIcon, SearchRemoveIcon } from '@hugeicons/core-free-icons'
import { useId, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { api } from '@/convex/_generated/api'
import { useToolFilters } from '../hooks/useToolFilters'
import { useToolPages } from '../hooks/useToolPages'
import { CATEGORY_LABELS } from '../labels'
import { CategoryNav } from './CategoryNav'
import { EmptyState } from './EmptyState'
import { LoadMoreButton } from './LoadMoreButton'
import { BookmarkButton } from './BookmarkButton'
import { ToolCard } from './ToolCard'
import { ToolGrid, ToolGridSkeleton } from './ToolGrid'

interface PublicToolFeedProps {
  /** Shown above the results, e.g. quick links. */
  intro?: ReactNode
}

/**
 * Available tools for anyone, signed in or not: categories with counts beside a photo grid,
 * filtered by `?category=` and `?q=` in the URL, five rows at a time with "Load more". Shows
 * no owner details; each card links to the tool's page, which asks signed-out visitors to
 * sign in first.
 */
export function PublicToolFeed({ intro }: PublicToolFeedProps) {
  const headingId = useId()
  const { category, search, args, setCategory, setSearch } = useToolFilters()
  const { measureGrid, tools, hasMore, loadingMore, loadMore } = useToolPages(api.tools.listPublic, args)
  const counts = useQuery(api.tools.publicCategoryCounts, {})
  const categoryLabel = category ? CATEGORY_LABELS[category] : null

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[16rem_minmax(0,1fr)] lg:items-start lg:gap-8">
      <aside className="min-w-0 lg:sticky lg:top-20">
        <CategoryNav value={category} onChange={(next) => void setCategory(next)} counts={counts} />
      </aside>
      <div className="min-w-0 space-y-6">
        {intro}
        <section ref={measureGrid} aria-labelledby={headingId} className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 id={headingId} className="text-xl font-semibold tracking-tight">
              {search ? `Results for “${search}”` : (categoryLabel ?? 'Available now')}
            </h2>
            {search && (
              <Button variant="ghost" size="sm" onClick={() => void setSearch('')}>
                Clear search
              </Button>
            )}
          </div>
          {tools === undefined ? (
            <ToolGridSkeleton dense />
          ) : tools.length === 0 ? (
            search ? (
              <EmptyState
                icon={SearchRemoveIcon}
                title={`No available tools match “${search}”${categoryLabel ? ` in ${categoryLabel.toLowerCase()}` : ''}.`}
                description="Try another word, or check back once your neighbors list more."
              />
            ) : (
              <EmptyState
                icon={PackageOpenIcon}
                title={
                  categoryLabel
                    ? `No ${categoryLabel.toLowerCase()} tools available right now.`
                    : 'No tools listed yet — be the first.'
                }
                description="Sign in to list something you rarely use."
              />
            )
          ) : (
            <>
              <ToolGrid dense>
                {tools.map((tool) => (
                  <ToolCard
                    key={tool._id}
                    tool={tool}
                    action={<BookmarkButton toolId={tool._id} toolName={tool.name} />}
                  />
                ))}
              </ToolGrid>
              {hasMore && <LoadMoreButton loading={loadingMore} onClick={loadMore} />}
            </>
          )}
        </section>
      </div>
    </div>
  )
}
