'use client'

import { useEffect } from 'react'
import { ReloadButton } from '@/components/common/ReloadButton'
import { ToolNotFound } from '@/features/lending/components/ToolNotFound'

/**
 * Catches errors from the edit page, such as a well-formed id that belongs to another
 * table (the query's argument validation rejects it). Internal details stay in the console.
 */
export default function EditListingError({ error }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <ToolNotFound
      title="We couldn't load this listing"
      description="The link may be wrong, or something went wrong on our side."
    >
      <ReloadButton />
    </ToolNotFound>
  )
}
