'use client'

import { PackageOpenIcon, SearchRemoveIcon } from '@hugeicons/core-free-icons'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { api } from '@/convex/_generated/api'
import { useSignedInQuery } from '../hooks/useSignedInQuery'
import { useToolFilters } from '../hooks/useToolFilters'
import { CATEGORY_LABELS } from '../labels'
import { CategoryNav } from './CategoryNav'
import { EmptyState } from './EmptyState'
import { BookmarkButton } from './BookmarkButton'
import { ToolCard } from './ToolCard'
import { ToolGrid, ToolGridSkeleton } from './ToolGrid'

/**
 * Every tool for signed-in neighbors, filtered by `?category=` and `?q=` in the URL. The
 * search box is in the top bar (`HeaderToolSearch`); this reads the same `?q=`.
 */
export function ToolBoard() {
  const { category, search, args, setCategory, setSearch } = useToolFilters()
  const tools = useSignedInQuery(api.tools.list, args)
  const categoryLabel = category ? CATEGORY_LABELS[category] : null

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[14rem_minmax(0,1fr)] lg:items-start lg:gap-8">
      <aside className="min-w-0 lg:sticky lg:top-6">
        <CategoryNav value={category} onChange={(next) => void setCategory(next)} />
      </aside>
      <div className="min-w-0 space-y-6">
        {tools === undefined ? (
          <ToolGridSkeleton />
        ) : tools.length === 0 ? (
          search ? (
            <EmptyState
              icon={SearchRemoveIcon}
              title={`No tools match “${search}”${categoryLabel ? ` in ${categoryLabel.toLowerCase()}` : ''}.`}
              description="Try another word, or list the tool yourself if you have one."
              action={
                <Button variant="outline" onClick={() => void setSearch('')}>
                  Clear search
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={PackageOpenIcon}
              title={
                categoryLabel ? `No ${categoryLabel.toLowerCase()} tools yet.` : 'No tools listed yet — be the first.'
              }
              description="Lend something you rarely use and help a neighbor out."
              action={
                <Button asChild>
                  <Link href="/listings/new">List a tool</Link>
                </Button>
              }
            />
          )
        ) : (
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
        )}
      </div>
    </div>
  )
}
