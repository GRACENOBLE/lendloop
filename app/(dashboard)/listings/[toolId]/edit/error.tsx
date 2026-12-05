'use client'

import { useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { ToolNotFound } from '@/features/lending/components/ToolNotFound'

/**
 * Catches errors from the edit-listing page, such as a well-formed id that belongs to another
 * table (the query's argument validation rejects it). Internal details stay in the console.
 */
export default function EditListingError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <ToolNotFound
      title="We couldn't load this listing"
      description="The link may be wrong, or something went wrong on our side."
    >
      <Button onClick={() => retry()}>Try again</Button>
    </ToolNotFound>
  )
}
