'use client'

import { PackageOpen } from 'lucide-react'
import Link from 'next/link'
import { parseAsStringLiteral, useQueryState } from 'nuqs'
import { Button } from '@/components/ui/button'
import { api } from '@/convex/_generated/api'
import { useSignedInQuery } from '../hooks/useSignedInQuery'
import { CATEGORIES, CATEGORY_LABELS } from '../labels'
import { CategoryFilter } from './CategoryFilter'
import { EmptyState } from './EmptyState'
import { ToolCard } from './ToolCard'
import { ToolGrid, ToolGridSkeleton } from './ToolGrid'

/** Every tool for signed-in neighbors, filtered by `?category=` in the URL. */
export function ToolBoard() {
  // Unknown values in the URL parse to null, so they show every category.
  const [category, setCategory] = useQueryState('category', parseAsStringLiteral(CATEGORIES))
  const tools = useSignedInQuery(api.tools.list, category ? { category } : {})

  return (
    <div className="space-y-8">
      <CategoryFilter value={category} onChange={(next) => void setCategory(next)} />
      {tools === undefined ? (
        <ToolGridSkeleton />
      ) : tools.length === 0 ? (
        <EmptyState
          icon={PackageOpen}
          title={
            category
              ? `No ${CATEGORY_LABELS[category].toLowerCase()} tools yet.`
              : 'No tools listed yet — be the first.'
          }
          description="Lend something you rarely use and help a neighbor out."
          action={
            <Button asChild>
              <Link href="/listings/new">List a tool</Link>
            </Button>
          }
        />
      ) : (
        <ToolGrid>
          {tools.map((tool) => (
            <ToolCard key={tool._id} tool={tool} availability={tool.availability} isMine={tool.isMine} />
          ))}
        </ToolGrid>
      )}
    </div>
  )
}
