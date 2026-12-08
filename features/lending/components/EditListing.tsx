'use client'

import { SquareLock02Icon } from '@hugeicons/core-free-icons'
import { useMutation } from 'convex/react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import posthog from 'posthog-js'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { api } from '@/convex/_generated/api'
import type { Id } from '@/convex/_generated/dataModel'
import type { ToolDetail } from '@/convex/tools'
import { errorMessage } from '../errors'
import { useSignedInQuery } from '../hooks/useSignedInQuery'
import { EmptyState } from './EmptyState'
import { ListingForm, ListingFormSkeleton, type ListingValues, type PhotoChange } from './ListingForm'
import { ToolNotFound } from './ToolNotFound'

/**
 * Edits one of the caller's listings. Whether they may is the server's call (`canEdit`
 * from `tools.get`; `tools.update` enforces it too), never worked out here from roles.
 */
export function EditListing({ toolId }: { toolId: Id<'tools'> }) {
  const tool = useSignedInQuery(api.tools.get, { toolId })

  if (tool === undefined) return <ListingFormSkeleton />
  if (tool === null) return <ToolNotFound />
  if (!tool.canEdit) {
    return (
      <EmptyState
        icon={SquareLock02Icon}
        title="Only the owner can edit this listing"
        description="You can still see it on the board."
        action={
          <Button asChild variant="outline">
            <Link href={`/tools/${tool._id}`}>Back to the listing</Link>
          </Button>
        }
      />
    )
  }
  return <EditListingForm tool={tool} />
}

function EditListingForm({ tool }: { tool: ToolDetail }) {
  const router = useRouter()
  const update = useMutation(api.tools.update)
  const toolPage = `/tools/${tool._id}`

  async function save(values: ListingValues, photo: PhotoChange) {
    try {
      // imageId left out keeps the photo; null removes it; an id replaces it.
      await update({ toolId: tool._id, ...values, ...(photo !== undefined ? { imageId: photo } : {}) })
      posthog.capture('listing_updated', {
        category: values.category,
        condition: values.condition,
        photo_change: photo === undefined ? 'unchanged' : photo === null ? 'removed' : 'replaced',
      })
      toast.success(`Saved your changes to ${values.name}.`)
      router.push(toolPage)
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't save your changes. Please try again."))
    }
  }

  return (
    <ListingForm
      initial={{
        values: { name: tool.name, category: tool.category, condition: tool.condition, description: tool.description },
        imageUrl: tool.imageUrl,
      }}
      submitLabel="Save changes"
      submittingLabel="Saving…"
      cancelHref={toolPage}
      onSubmit={save}
    />
  )
}
