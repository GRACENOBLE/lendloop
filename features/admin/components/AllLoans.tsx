'use client'

import { ArrowDataTransferHorizontalIcon } from '@hugeicons/core-free-icons'
import Link from 'next/link'
import { useState } from 'react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { api } from '@/convex/_generated/api'
import type { AdminLoan, LoanStatus } from '@/convex/loans'
import { LoanStatusBadge } from '@/features/lending/components/Badges'
import { EmptyState } from '@/features/lending/components/EmptyState'
import { RequestList, RequestListSkeleton } from '@/features/lending/components/RequestList'
import { formatDateRange } from '@/features/lending/dates'
import { useSignedInQuery } from '@/features/lending/hooks/useSignedInQuery'
import { LOAN_STATUS_LABELS } from '@/features/lending/labels'

const ANY = 'any'
const STATUSES = Object.keys(LOAN_STATUS_LABELS) as LoanStatus[]

/** Admins: every loan and request (`loans.all`), newest first, filterable by status. */
export function AllLoans() {
  const [status, setStatus] = useState<LoanStatus | typeof ANY>(ANY)
  const loans = useSignedInQuery(api.loans.all, status === ANY ? {} : { status })

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-muted-foreground">
          {loans === undefined ? ' ' : `${loans.length} ${loans.length === 1 ? 'loan' : 'loans'}`}
        </p>
        <Select value={status} onValueChange={(value) => setStatus(value as LoanStatus | typeof ANY)}>
          <SelectTrigger aria-label="Filter by status" className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>All statuses</SelectItem>
            {STATUSES.map((value) => (
              <SelectItem key={value} value={value}>
                {LOAN_STATUS_LABELS[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {loans === undefined ? (
        <RequestListSkeleton />
      ) : loans.length === 0 ? (
        <EmptyState
          icon={ArrowDataTransferHorizontalIcon}
          title={status === ANY ? 'No loans yet.' : `No ${LOAN_STATUS_LABELS[status].toLowerCase()} loans.`}
          description="Requests show up here as soon as neighbors make them."
        />
      ) : (
        <RequestList>
          {loans.map((loan) => (
            <AdminLoanRow key={loan._id} loan={loan} />
          ))}
        </RequestList>
      )}
    </div>
  )
}

function AdminLoanRow({ loan }: { loan: AdminLoan }) {
  return (
    <li className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:gap-4">
      <div className="min-w-0 flex-1 space-y-0.5">
        {loan.toolName === null ? (
          <p className="truncate font-medium text-muted-foreground">Removed tool</p>
        ) : (
          <Link href={`/tools/${loan.toolId}`} className="block truncate font-medium hover:underline">
            {loan.toolName}
          </Link>
        )}
        <p className="text-sm text-muted-foreground">
          <span className="text-foreground">{loan.borrowerName}</span> borrowing from{' '}
          <span className="text-foreground">{loan.ownerName}</span>
          <span aria-hidden> · </span>
          <span>{formatDateRange(loan.startDate, loan.endDate)}</span>
        </p>
      </div>
      <LoanStatusBadge status={loan.status} />
    </li>
  )
}
