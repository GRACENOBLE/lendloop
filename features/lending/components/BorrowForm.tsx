'use client'

import { useMutation } from 'convex/react'
import { useId, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { api } from '@/convex/_generated/api'
import type { Id } from '@/convex/_generated/dataModel'
import { addDays, MAX_LOAN_DAYS, todayIso, validateLoanRange } from '../dates'
import { errorMessage } from '../errors'

interface BorrowFormProps {
  toolId: Id<'tools'>
  onLoan: boolean
}

/** Start and end dates for a borrow request, checked here with the server's rules. */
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

  // Native date pickers get the same limits; the form validates itself so the
  // messages are ours (noValidate).
  const startOrToday = startDate && startDate >= today ? startDate : today
  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-4 rounded-2xl border bg-card p-5 sm:p-6">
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
          <Input
            id={`${id}-start`}
            type="date"
            value={startDate}
            min={today}
            onChange={(e) => setStartDate(e.target.value)}
            aria-invalid={error ? true : undefined}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${id}-end`}>Until</Label>
          <Input
            id={`${id}-end`}
            type="date"
            value={endDate}
            min={startOrToday}
            max={addDays(startOrToday, MAX_LOAN_DAYS - 1)}
            onChange={(e) => setEndDate(e.target.value)}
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
