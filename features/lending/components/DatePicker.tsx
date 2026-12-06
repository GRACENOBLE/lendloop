'use client'

import { Calendar03Icon } from '@hugeicons/core-free-icons'
import { useState } from 'react'
import { Icon } from '@/components/common/Icon'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { formatDate, fromIsoDate, toIsoDate } from '../dates'

interface DatePickerProps {
  /** For a `<Label htmlFor>`, which names the trigger. */
  id: string
  /** `YYYY-MM-DD`. */
  value: string
  onChange: (value: string) => void
  /** The first and last days that can be picked, `YYYY-MM-DD`; the rest are disabled. */
  min?: string
  max?: string
  /** For the trigger. */
  className?: string
  'aria-invalid'?: boolean
}

/**
 * shadcn's date picker: a button showing the date ("Mar 10, 2026") that opens a Calendar in a
 * popover. Dates go in and out as `YYYY-MM-DD`, like the rest of the app; picking a day closes it.
 */
export function DatePicker({ id, value, onChange, min, max, className, ...props }: DatePickerProps) {
  const [open, setOpen] = useState(false)
  const selected = fromIsoDate(value)
  const first = min ? fromIsoDate(min) : undefined
  const last = max ? fromIsoDate(max) : undefined

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          aria-invalid={props['aria-invalid']}
          className={cn('h-9 w-full justify-between px-2.5 text-base font-normal md:text-sm', className)}
        >
          {selected ? formatDate(value) : <span className="text-muted-foreground">Pick a date</span>}
          <Icon icon={Calendar03Icon} className="size-4 text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          required
          selected={selected}
          defaultMonth={selected}
          disabled={[...(first ? [{ before: first }] : []), ...(last ? [{ after: last }] : [])]}
          onSelect={(date) => {
            onChange(toIsoDate(date))
            setOpen(false)
          }}
          autoFocus
        />
      </PopoverContent>
    </Popover>
  )
}
