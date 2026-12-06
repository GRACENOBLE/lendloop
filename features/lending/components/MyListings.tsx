'use client'

import { PackageIcon } from '@hugeicons/core-free-icons'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { api } from '@/convex/_generated/api'
import { useSignedInQuery } from '../hooks/useSignedInQuery'
import { EmptyState } from './EmptyState'
import { ToolCard } from './ToolCard'
import { ToolGrid, ToolGridSkeleton } from './ToolGrid'

/** The caller's own tools with how many requests wait for a decision. */
export function MyListings() {
  const listings = useSignedInQuery(api.tools.myListings, {})

  if (listings === undefined) return <ToolGridSkeleton count={4} action={false} />
  if (listings.length === 0) {
    return (
      <EmptyState
        icon={PackageIcon}
        title="You haven't listed anything yet."
        description="That ladder or drill you rarely use could save a neighbor a trip to the store."
        action={
          <Button asChild>
            <Link href="/listings/new">List your first tool</Link>
          </Button>
        }
      />
    )
  }

  return (
    <ToolGrid>
      {listings.map((tool) => (
        <ToolCard key={tool._id} tool={tool} availability={tool.availability}>
          {tool.pendingRequestCount > 0 && (
            <p className="mt-auto text-sm font-medium text-primary">
              {tool.pendingRequestCount} {tool.pendingRequestCount === 1 ? 'request' : 'requests'} waiting
            </p>
          )}
        </ToolCard>
      ))}
    </ToolGrid>
  )
}
