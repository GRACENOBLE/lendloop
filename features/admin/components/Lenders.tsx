'use client'

import { UserGroupIcon } from '@hugeicons/core-free-icons'
import { useMutation } from 'convex/react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Switch } from '@/components/ui/switch'
import { api } from '@/convex/_generated/api'
import type { Lender } from '@/convex/users'
import { initialsOf } from '@/lib/initials'
import { TrustedLenderBadge } from '@/features/lending/components/Badges'
import { EmptyState } from '@/features/lending/components/EmptyState'
import { RequestList, RequestListSkeleton } from '@/features/lending/components/RequestList'
import { errorMessage } from '@/features/lending/errors'
import { useSignedInQuery } from '@/features/lending/hooks/useSignedInQuery'

/** Admins: neighbors with listings (`users.lenders`), each with a Trusted Lender switch. */
export function Lenders() {
  const lenders = useSignedInQuery(api.users.lenders, {})

  if (lenders === undefined) return <RequestListSkeleton />
  if (lenders.length === 0) {
    return (
      <EmptyState
        icon={UserGroupIcon}
        title="No lenders yet."
        description="Neighbors show up here once they list a tool."
        className="my-auto"
      />
    )
  }
  return (
    <RequestList>
      {lenders.map((lender) => (
        <LenderRow key={lender._id} lender={lender} />
      ))}
    </RequestList>
  )
}

function LenderRow({ lender }: { lender: Lender }) {
  const setTrusted = useMutation(api.users.setTrustedLender)
  const [isBusy, setIsBusy] = useState(false)

  async function toggle(trusted: boolean) {
    setIsBusy(true)
    try {
      await setTrusted({ userId: lender._id, trusted })
      toast.success(trusted ? `${lender.name} is a Trusted Lender.` : `${lender.name} is no longer a Trusted Lender.`)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setIsBusy(false)
    }
  }

  return (
    <li className="flex items-center gap-4 p-4">
      <Avatar aria-hidden className="size-10">
        {lender.photoUrl && <AvatarImage src={lender.photoUrl} alt="" />}
        <AvatarFallback>{initialsOf(lender.name, lender.email)}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate font-medium">{lender.name}</p>
          {lender.trustedLender && <TrustedLenderBadge />}
        </div>
        <p className="truncate text-sm text-muted-foreground">
          {lender.email && (
            <>
              <span>{lender.email}</span>
              <span aria-hidden> · </span>
            </>
          )}
          <span>
            {lender.listingCount} {lender.listingCount === 1 ? 'listing' : 'listings'}
          </span>
        </p>
      </div>
      <Switch
        aria-label={`Trusted Lender: ${lender.name}`}
        checked={lender.trustedLender}
        disabled={isBusy}
        onCheckedChange={(checked) => void toggle(checked)}
      />
    </li>
  )
}
