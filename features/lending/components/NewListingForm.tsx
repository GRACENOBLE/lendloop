'use client'

import { useMutation } from 'convex/react'
import { useRouter } from 'next/navigation'
import posthog from 'posthog-js'
import { toast } from 'sonner'
import { api } from '@/convex/_generated/api'
import { errorMessage } from '../errors'
import { ListingForm, type ListingValues, type PhotoChange } from './ListingForm'

/** Lists a tool owned by the caller, with an optional photo uploaded on selection. */
export function NewListingForm() {
  const router = useRouter()
  const create = useMutation(api.tools.create)

  async function save(values: ListingValues, photo: PhotoChange) {
    try {
      await create({ ...values, ...(photo ? { imageId: photo } : {}) })
      posthog.capture('listing_created', {
        category: values.category,
        condition: values.condition,
        has_photo: photo !== undefined,
      })
      toast.success(`${values.name} is on the board.`)
      router.push('/listings')
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't list your tool. Please try again."))
    }
  }

  return <ListingForm submitLabel="List tool" submittingLabel="Listing…" cancelHref="/listings" onSubmit={save} />
}
