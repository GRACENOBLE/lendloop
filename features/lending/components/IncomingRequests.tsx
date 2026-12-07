'use client'

import { useMutation } from 'convex/react'
import { InboxIcon } from '@hugeicons/core-free-icons'
import Link from 'next/link'
import posthog from 'posthog-js'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { api } from '@/convex/_generated/api'
import { useSignedInQuery } from '../hooks/useSignedInQuery'
import type { IncomingRequest } from '@/convex/loans'
import { formatDateRange } from '../dates'
import { errorMessage } from '../errors'
import { AutomationNote } from './AutomationNote'
import { LoanStatusBadge } from './Badges'
import { EmptyState } from './EmptyState'
import { RequestList, RequestListSkeleton } from './RequestList'

/** Requests on the caller's tools, with the owner's actions for each status. */
export function IncomingRequests() {
  const requests = useSignedInQuery(api.loans.incoming, {})

  if (requests === undefined) return <RequestListSkeleton />
  if (requests.length === 0) {
    return (
      <EmptyState
        icon={InboxIcon}
        title="No requests yet."
        description="When a neighbor asks to borrow one of your tools, it shows up here."
      />
    )
  }

  return (
    <RequestList>
      {requests.map((request) => (
        <IncomingRequestRow key={request._id} request={request} />
      ))}
    </RequestList>
  )
}

function IncomingRequestRow({ request }: { request: IncomingRequest }) {
  const approve = useMutation(api.loans.approve)
  const decline = useMutation(api.loans.decline)
  const markReturned = useMutation(api.loans.markReturned)
  const [isBusy, setIsBusy] = useState(false)

  async function run(action: typeof approve, status: 'approved' | 'declined' | 'returned') {
    setIsBusy(true)
    try {
      await action({ loanId: request._id })
      posthog.capture('loan_request_updated', { status })
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setIsBusy(false)
    }
  }

  return (
    <li className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1 space-y-0.5">
        <Link href={`/tools/${request.toolId}`} className="block truncate font-medium hover:underline">
          {request.toolName}
        </Link>
        <p className="text-sm text-muted-foreground">
          <span className="text-foreground">{request.borrowerName}</span>
          <span aria-hidden> · </span>
          <span>{formatDateRange(request.startDate, request.endDate)}</span>
        </p>
        {request.lastAutomation && <AutomationNote activity={request.lastAutomation} viewer="owner" />}
      </div>
      <div className="flex items-center gap-2">
        <LoanStatusBadge status={request.status} />
        {request.status === 'pending' && (
          <>
            <Button size="sm" variant="outline" disabled={isBusy} onClick={() => run(decline, 'declined')}>
              Decline
            </Button>
            <Button size="sm" disabled={isBusy} onClick={() => run(approve, 'approved')}>
              Approve
            </Button>
          </>
        )}
        {request.status === 'approved' && (
          <Button size="sm" variant="outline" disabled={isBusy} onClick={() => run(markReturned, 'returned')}>
            Mark returned
          </Button>
        )}
      </div>
    </li>
  )
}
