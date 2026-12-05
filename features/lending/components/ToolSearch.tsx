'use client'

import { Search01Icon } from '@hugeicons/core-free-icons'
import { useId, useState } from 'react'
import { Icon } from '@/components/common/Icon'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useToolFilters } from '../hooks/useToolFilters'

interface ToolSearchProps {
  className?: string
  /** A slim box for a header bar: no Search button (Enter submits), muted, no ring. */
  compact?: boolean
  /** What submitting does; by default it writes `?q=` to the current URL. */
  onSearch?: (value: string) => void
}

/** A search box for tool names; submitting writes `?q=` to the URL, or calls `onSearch`. */
export function ToolSearch({ className, compact = false, onSearch }: ToolSearchProps) {
  const id = useId()
  const { search, setSearch } = useToolFilters()
  const [value, setValue] = useState(search)
  // Follow the URL when the search changes elsewhere, e.g. "Clear search".
  const [shown, setShown] = useState(search)
  if (search !== shown) {
    setShown(search)
    setValue(search)
  }

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault()
        if (onSearch) onSearch(value)
        else void setSearch(value)
      }}
      className={cn(
        'flex w-full items-center gap-1 text-foreground',
        compact
          ? 'rounded-lg bg-muted focus-within:ring-2 focus-within:ring-ring/50'
          : 'rounded-xl bg-background p-1.5 shadow-sm ring-1 ring-border focus-within:ring-2 focus-within:ring-ring',
        className,
      )}
    >
      <label htmlFor={id} className="sr-only">
        Search tools
      </label>
      <Icon icon={Search01Icon} className="ml-2 size-4 shrink-0 text-muted-foreground" />
      <input
        id={id}
        type="search"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={compact ? 'Search tools' : 'What do you need to borrow?'}
        maxLength={100}
        className={cn(
          'min-w-0 flex-1 bg-transparent px-2 outline-none placeholder:text-muted-foreground',
          compact ? 'h-9 text-sm' : 'h-10 text-base',
        )}
      />
      {!compact && (
        <Button type="submit" className="h-10 rounded-lg px-4">
          Search
        </Button>
      )}
    </form>
  )
}
