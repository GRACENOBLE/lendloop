'use client'

import { PackageOpenIcon, SearchRemoveIcon } from '@hugeicons/core-free-icons'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { api } from '@/convex/_generated/api'
import { useSignedInQuery } from '../hooks/useSignedInQuery'
import { useToolFilters } from '../hooks/useToolFilters'
import { CATEGORY_LABELS } from '../labels'
import { EmptyState } from './EmptyState'
import { BookmarkButton } from './BookmarkButton'
import { ToolCard } from './ToolCard'
import { ToolGrid, ToolGridSkeleton } from './ToolGrid'

/** "garden", "garden or kitchen", "garden, kitchen or camping". */
const orList = new Intl.ListFormat('en', { type: 'disjunction' })

/**
 * Every tool for signed-in neighbors, filtered by `?category=` (any number) and `?q=` in
 * the URL. The search box and the category filter are in the top bar
 * (`HeaderToolSearch`); this reads the same URL.
 */
export function ToolBoard() {
  const { categories, search, args, setSearch, clearCategories } = useToolFilters()
  const tools = useSignedInQuery(api.tools.list, args)
  const picked = categories.length ? orList.format(categories.map((c) => CATEGORY_LABELS[c].toLowerCase())) : null

  if (tools === undefined) return <ToolGridSkeleton />
  if (tools.length === 0) {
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

  return (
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
  )
}
