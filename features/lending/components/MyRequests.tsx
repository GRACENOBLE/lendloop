'use client'

import { SentIcon } from '@hugeicons/core-free-icons'
import { useMutation } from 'convex/react'
import Link from 'next/link'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { api } from '@/convex/_generated/api'
import type { MyRequest } from '@/convex/loans'
import { errorMessage } from '../errors'
import { useSignedInQuery } from '../hooks/useSignedInQuery'
import { formatDateRange } from '../dates'
import { LoanStatusBadge } from './Badges'
import { EmptyState } from './EmptyState'
import { RequestList, RequestListSkeleton } from './RequestList'
import { ToolImage } from './ToolImage'

/** Requests the caller made as a borrower, newest first. Pending ones can be withdrawn. */
export function MyRequests() {
  const requests = useSignedInQuery(api.loans.myRequests, {})

  if (requests === undefined) return <RequestListSkeleton />
  if (requests.length === 0) {
    return (
      <EmptyState
        icon={SentIcon}
        title="You haven't asked to borrow anything yet."
        description="Find something on the board and pick the dates you need it."
        action={
          <Button asChild>
            <Link href="/tools">Browse the board</Link>
          </Button>
        }
      />
    )
  }

  return (
    <RequestList>
      {requests.map((request) => (
        <MyRequestRow key={request._id} request={request} />
      ))}
    </RequestList>
  )
}

function MyRequestRow({ request }: { request: MyRequest }) {
  const cancel = useMutation(api.loans.cancel)
  const [isBusy, setIsBusy] = useState(false)

  async function withdraw() {
    setIsBusy(true)
    try {
      await cancel({ loanId: request._id })
      toast.success(`Withdrew your request for ${request.toolName}.`)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setIsBusy(false)
    }
  }

  return (
    <li className="flex items-center gap-4 p-4">
      <ToolImage
        src={request.imageUrl}
        category={request.toolCategory}
        alt=""
        className="w-16 shrink-0 rounded-lg sm:w-20"
        iconClassName="size-5"
      />
      <div className="min-w-0 flex-1 space-y-0.5">
        <Link href={`/tools/${request.toolId}`} className="block truncate font-medium hover:underline">
          {request.toolName}
        </Link>
        <p className="text-sm text-muted-foreground">
          <span>{formatDateRange(request.startDate, request.endDate)}</span>
          <span aria-hidden> · </span>
          <span>from {request.ownerName}</span>
        </p>
      </div>
      <div className="flex flex-col-reverse items-end gap-2 sm:flex-row sm:items-center">
        {request.status === 'pending' && (
          <Button size="sm" variant="ghost" disabled={isBusy} onClick={withdraw}>
            Withdraw
          </Button>
        )}
        <LoanStatusBadge status={request.status} />
      </div>
    </li>
  )
}
