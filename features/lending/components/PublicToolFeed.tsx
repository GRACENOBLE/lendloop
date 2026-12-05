'use client'

import { useQuery } from 'convex/react'
import { PackageOpen } from 'lucide-react'
import { useState } from 'react'
import { api } from '@/convex/_generated/api'
import type { ToolCategory } from '@/convex/tools'
import { CATEGORY_LABELS } from '../labels'
import { CategoryFilter } from './CategoryFilter'
import { EmptyState } from './EmptyState'
import { ToolCard } from './ToolCard'
import { ToolGrid, ToolGridSkeleton } from './ToolGrid'

/**
 * Available tools for anyone, signed in or not. Shows no owner details; each card
 * links to the tool's page, which asks signed-out visitors to sign in first.
 */
export function PublicToolFeed() {
  const [category, setCategory] = useState<ToolCategory | null>(null)
  const tools = useQuery(api.tools.listPublic, category ? { category } : {})

  return (
    <div className="space-y-8">
      <CategoryFilter value={category} onChange={setCategory} />
      {tools === undefined ? (
        <ToolGridSkeleton />
      ) : tools.length === 0 ? (
        <EmptyState
          icon={PackageOpen}
          title={
            category
              ? `No ${CATEGORY_LABELS[category].toLowerCase()} tools available right now.`
              : 'No tools listed yet — be the first.'
          }
          description="Sign in to list something you rarely use."
        />
      ) : (
        <ToolGrid>
          {tools.map((tool) => (
            <ToolCard key={tool._id} tool={tool} />
          ))}
        </ToolGrid>
      )}
    </div>
  )
}
