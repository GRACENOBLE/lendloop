'use client'

import { useMutation } from 'convex/react'
import { useId, useState, type FormEvent } from 'react'
import type { DateRange } from 'react-day-picker'
import posthog from 'posthog-js'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { api } from '@/convex/_generated/api'
import type { Id } from '@/convex/_generated/dataModel'
import { cn } from '@/lib/utils'
import {
  addDays,
  formatDateRange,
  fromIsoDate,
  loanDays,
  MAX_LOAN_DAYS,
  todayIso,
  toIsoDate,
  validateLoanRange,
} from '../dates'
import { errorMessage } from '../errors'

interface BorrowFormProps {
  toolId: Id<'tools'>
  onLoan: boolean
}

/** How far the last day can be from the first: a loan counts both. */
const REACH = MAX_LOAN_DAYS - 1

/**
 * A borrow request, on a muted panel with no outline: shadcn's Calendar in range mode, shown
 * right there on a white card, then the dates picked and the send button. The first click
 * picks the first day and the second the last (either order); the next click starts over.
 * While the last day is being picked, days more than 30 days away, counting both ends, are
 * disabled, so a loan can't run too long; past days always are. A first day alone is a
 * one-day loan. The dates are still checked on sending, with the server's rules, since a
 * page left open past midnight can start in the past.
 */
export function BorrowForm({ toolId, onLoan }: BorrowFormProps) {
  const request = useMutation(api.loans.request)
  const today = todayIso()
  const [range, setRange] = useState<DateRange | undefined>()
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const headingId = useId()

  const startDate = range?.from ? toIsoDate(range.from) : ''
  const endDate = range?.to ? toIsoDate(range.to) : startDate
  const days = startDate ? loanDays(startDate, endDate) : null
  // Only while the last day is being picked: once a range is complete, any day starts anew.
  const picking = range?.from && !range.to ? startDate : null

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const problem = validateLoanRange(startDate, endDate, todayIso())
    setError(problem)
    if (problem) return

    setIsSubmitting(true)
    try {
      await request({ toolId, startDate, endDate })
      posthog.capture('loan_requested', { loan_days: days, requested_while_on_loan: onLoan })
      toast.success('Request sent. The owner will approve or decline it.')
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't send your request. Please try again."))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form
      noValidate
      aria-labelledby={headingId}
      onSubmit={handleSubmit}
      className="space-y-4 rounded-2xl bg-muted p-5 sm:p-6"
    >
      <div className="space-y-1">
        <h2 id={headingId} className="font-medium">
          Ask to borrow it
        </h2>
        <p className="text-sm text-muted-foreground">
          {onLoan
            ? "It's on loan right now, but you can ask for later dates."
            : `Pick the first and last day (up to ${MAX_LOAN_DAYS} days).`}
        </p>
      </div>
      <div className="rounded-xl bg-background p-2 sm:p-3">
        <Calendar
          mode="range"
          resetOnSelect
          selected={range}
          onSelect={(next) => {
            setRange(next)
            setError(null)
          }}
          max={REACH}
          defaultMonth={fromIsoDate(today)}
          startMonth={fromIsoDate(today)}
          disabled={[
            { before: fromIsoDate(today)! },
            ...(picking
              ? [{ before: fromIsoDate(addDays(picking, -REACH))! }, { after: fromIsoDate(addDays(picking, REACH))! }]
              : []),
          ]}
          // Across the card's width: the root is w-fit in components/ui/calendar.tsx, and its
          // columns stretch with it. The day cells are square there, so they'd grow as tall as
          // they are wide; here they stay a cell tall.
          className={cn(
            'w-full! p-0 [--cell-size:--spacing(9)] sm:[--cell-size:--spacing(10)]',
            '[&_button[data-day]]:aspect-auto [&_button[data-day]]:h-(--cell-size) [&_td[data-day]]:aspect-auto',
          )}
        />
      </div>
      <p data-testid="borrow-summary" aria-live="polite" className="text-sm">
        {startDate ? (
          <>
            <span className="font-medium">{formatDateRange(startDate, endDate)}</span>
            <span className="text-muted-foreground">
              {' '}
              · {days} {days === 1 ? 'day' : 'days'}
            </span>
          </>
        ) : (
          <span className="text-muted-foreground">No dates picked yet.</span>
        )}
      </p>
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={isSubmitting} className="w-full sm:w-auto">
        {isSubmitting ? 'Sending…' : 'Request to borrow'}
      </Button>
    </form>
  )
}
