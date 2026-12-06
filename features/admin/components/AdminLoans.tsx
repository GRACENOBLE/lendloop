'use client'

import { ArrowDataTransferHorizontalIcon, SquareLock02Icon } from '@hugeicons/core-free-icons'
import { useMutation, usePaginatedQuery } from 'convex/react'
import Link from 'next/link'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { api } from '@/convex/_generated/api'
import type { AdminLoan } from '@/convex/admin'
import { LoanStatusBadge, TrustedLenderBadge } from '@/features/lending/components/Badges'
import { EmptyState } from '@/features/lending/components/EmptyState'
import { RequestList, RequestListSkeleton } from '@/features/lending/components/RequestList'
import { formatDateRange } from '@/features/lending/dates'
import { errorMessage } from '@/features/lending/errors'
import { useSignedInQuery } from '@/features/lending/hooks/useSignedInQuery'

const PAGE_SIZE = 25

/**
 * Every loan and request, newest first, for admins, 25 at a time, with a switch per row
 * to mark the lender trusted. `admin.allLoans` throws for anyone else, so it only runs
 * once `users.me` says the caller is an admin; the server checks again regardless.
 */
export function AdminLoans() {
  const me = useSignedInQuery(api.users.me, {})
  const isAdmin = me?.isAdmin === true
  const { results, status, loadMore } = usePaginatedQuery(api.admin.allLoans, isAdmin ? {} : 'skip', {
    initialNumItems: PAGE_SIZE,
  })

  if (me === undefined) return <RequestListSkeleton />
  if (!isAdmin) {
    return (
      <EmptyState
        icon={SquareLock02Icon}
        title="Admins only"
        description="This page is for LendLoop admins."
        action={
          <Button asChild>
            <Link href="/tools">Back to the board</Link>
          </Button>
        }
      />
    )
  }
  if (status === 'LoadingFirstPage') return <RequestListSkeleton />
  if (results.length === 0) {
    return (
      <EmptyState
        icon={ArrowDataTransferHorizontalIcon}
        title="No loans yet."
        description="Borrow requests and loans between neighbors show up here."
      />
    )
  }

  return (
    <div className="space-y-6">
      <RequestList>
        {results.map((loan) => (
          <AdminLoanRow key={loan._id} loan={loan} />
        ))}
      </RequestList>
      {(status === 'CanLoadMore' || status === 'LoadingMore') && (
        <div className="flex justify-center">
          <Button variant="outline" disabled={status === 'LoadingMore'} onClick={() => loadMore(PAGE_SIZE)}>
            {status === 'LoadingMore' ? 'Loading…' : 'Load more'}
          </Button>
        </div>
      )}
    </div>
  )
}

function AdminLoanRow({ loan }: { loan: AdminLoan }) {
  const setTrustedLender = useMutation(api.admin.setTrustedLender)
  const [isBusy, setIsBusy] = useState(false)

  async function toggleTrusted() {
    const trusted = !loan.ownerTrusted
    setIsBusy(true)
    try {
      await setTrustedLender({ userId: loan.ownerId, trusted })
      toast.success(
        trusted ? `${loan.ownerName} is now a trusted lender.` : `${loan.ownerName} is no longer a trusted lender.`,
      )
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't update the lender. Please try again."))
    } finally {
      setIsBusy(false)
    }
  }

  return (
    <li className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1 space-y-1">
        {loan.toolName === null ? (
          <span className="block truncate font-medium text-muted-foreground">Removed listing</span>
        ) : (
          <Link href={`/tools/${loan.toolId}`} className="block truncate font-medium hover:underline">
            {loan.toolName}
          </Link>
        )}
        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-muted-foreground">
          <span>Lent by</span>
          <span className="text-foreground">{loan.ownerName}</span>
          {loan.ownerTrusted && <TrustedLenderBadge />}
          <span>to</span>
          <span className="text-foreground">{loan.borrowerName}</span>
          <span aria-hidden>·</span>
          <span>{formatDateRange(loan.startDate, loan.endDate)}</span>
        </p>
      </div>
      <div className="flex items-center gap-2">
        <LoanStatusBadge status={loan.status} />
        <Button size="sm" variant="outline" disabled={isBusy} onClick={toggleTrusted}>
          {loan.ownerTrusted ? 'Remove trusted' : 'Mark trusted'}
          <span className="sr-only">: {loan.ownerName}</span>
        </Button>
      </div>
    </li>
  )
}
