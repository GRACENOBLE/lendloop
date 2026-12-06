'use client'

import { useMutation } from 'convex/react'
import { useId, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { api } from '@/convex/_generated/api'
import type { Id } from '@/convex/_generated/dataModel'
import { cn } from '@/lib/utils'
import { addDays, MAX_LOAN_DAYS, todayIso, validateLoanRange } from '../dates'
import { errorMessage } from '../errors'
import { DatePicker } from './DatePicker'

interface BorrowFormProps {
  toolId: Id<'tools'>
  onLoan: boolean
}

/**
 * White on the muted panel, in both themes: the fill sets them apart, so neither needs an
 * outline. They stay white while their calendar is open, ringed like a focused field.
 */
const FIELD = cn(
  'border-transparent bg-background hover:bg-background dark:border-transparent dark:bg-background dark:hover:bg-background',
  'aria-expanded:bg-background aria-expanded:ring-3 aria-expanded:ring-ring/50',
)

/**
 * Start and end dates for a borrow request, checked here with the server's rules. The form is
 * a muted panel with no outline, with shadcn date pickers white on it. Past days can't be
 * picked, nor end dates before the start or more than MAX_LOAN_DAYS days from it; moving the
 * start drags the end along to stay in range. The form still checks the dates on sending,
 * since a page left open past midnight can start in the past.
 */
export function BorrowForm({ toolId, onLoan }: BorrowFormProps) {
  const request = useMutation(api.loans.request)
  const today = todayIso()
  const [startDate, setStartDate] = useState(today)
  const [endDate, setEndDate] = useState(today)
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const id = useId()

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const problem = validateLoanRange(startDate, endDate, todayIso())
    setError(problem)
    if (problem) return

    setIsSubmitting(true)
    try {
      await request({ toolId, startDate, endDate })
      toast.success('Request sent. The owner will approve or decline it.')
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't send your request. Please try again."))
    } finally {
      setIsSubmitting(false)
    }
  }

  const startOrToday = startDate && startDate >= today ? startDate : today
  const lastEnd = (start: string) => addDays(start, MAX_LOAN_DAYS - 1)

  function changeStart(next: string) {
    setStartDate(next)
    if (endDate < next) setEndDate(next)
    else if (endDate > lastEnd(next)) setEndDate(lastEnd(next))
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-4 rounded-2xl bg-muted p-5 sm:p-6">
      <div className="space-y-1">
        <h2 className="font-medium">Ask to borrow it</h2>
        <p className="text-sm text-muted-foreground">
          {onLoan
            ? "It's on loan right now, but you can ask for later dates."
            : `Pick your dates — up to ${MAX_LOAN_DAYS} days.`}
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={`${id}-start`}>From</Label>
          <DatePicker
            id={`${id}-start`}
            value={startDate}
            min={today}
            onChange={changeStart}
            className={FIELD}
            aria-invalid={error ? true : undefined}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${id}-end`}>Until</Label>
          <DatePicker
            id={`${id}-end`}
            value={endDate}
            min={startOrToday}
            max={lastEnd(startOrToday)}
            onChange={setEndDate}
            className={FIELD}
            aria-invalid={error ? true : undefined}
          />
        </div>
      </div>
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
