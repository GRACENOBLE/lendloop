'use client'

import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/convex/_generated/api'
import type { Id } from '@/convex/_generated/dataModel'
import Link from 'next/link'
import { useSignedInQuery } from '../hooks/useSignedInQuery'
import { ListingForm } from './ListingForm'
import { ToolNotFound } from './ToolNotFound'

/**
 * Loads a listing into `ListingForm` for its owner. Anyone else, an admin included, gets a
 * note instead; `tools.update` would refuse them anyway.
 */
export function EditListing({ toolId }: { toolId: Id<'tools'> }) {
  const tool = useSignedInQuery(api.tools.get, { toolId })

  if (tool === undefined) {
    return (
      <div data-testid="edit-listing-skeleton" aria-busy="true" className="space-y-6">
        <Skeleton className="h-9 w-full" />
        <div className="grid gap-6 sm:grid-cols-2">
          <Skeleton className="h-9" />
          <Skeleton className="h-9" />
        </div>
        <Skeleton className="h-28 w-full" />
      </div>
    )
  }
  if (tool === null) return <ToolNotFound />
  if (!tool.isMine) {
    return (
      <ToolNotFound
        title="Only its owner can edit this listing"
        description={`${tool.name} is ${tool.ownerName}’s listing.`}
      >
        <Button asChild>
          <Link href={`/tools/${tool._id}`}>Back to the tool</Link>
        </Button>
      </ToolNotFound>
    )
  }
  return <ListingForm tool={tool} />
}
