'use client'

import { SentIcon } from '@hugeicons/core-free-icons'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { api } from '@/convex/_generated/api'
import { useSignedInQuery } from '../hooks/useSignedInQuery'
import { formatDateRange } from '../dates'
import { AutomationNote } from './AutomationNote'
import { LoanStatusBadge, TrustedLenderBadge } from './Badges'
import { EmptyState } from './EmptyState'
import { RequestList, RequestListSkeleton } from './RequestList'
import { ToolImage } from './ToolImage'

/** Requests the caller made as a borrower, newest first. */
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
        <li key={request._id} className="flex items-center gap-4 p-4">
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
            <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-muted-foreground">
              <span>{formatDateRange(request.startDate, request.endDate)}</span>
              <span aria-hidden>·</span>
              <span>from {request.ownerName}</span>
              {request.ownerTrusted && <TrustedLenderBadge />}
            </p>
            {request.lastAutomation && <AutomationNote activity={request.lastAutomation} viewer="borrower" />}
          </div>
          <LoanStatusBadge status={request.status} />
        </li>
      ))}
    </RequestList>
  )
}
