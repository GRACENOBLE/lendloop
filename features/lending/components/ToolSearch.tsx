'use client'

import { Search01Icon } from '@hugeicons/core-free-icons'
import { useId, useState } from 'react'
import { Icon } from '@/components/common/Icon'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useToolFilters } from '../hooks/useToolFilters'

/** A search box for tool names; submitting writes `?q=` to the URL. */
export function ToolSearch({ className }: { className?: string }) {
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
        void setSearch(value)
      }}
      className={cn(
        'flex w-full items-center gap-1 rounded-xl bg-background p-1.5 text-foreground shadow-sm ring-1 ring-border focus-within:ring-2 focus-within:ring-ring',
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
        placeholder="What do you need to borrow?"
        maxLength={100}
        className="h-10 min-w-0 flex-1 bg-transparent px-2 text-base outline-none placeholder:text-muted-foreground"
      />
      <Button type="submit" className="h-10 rounded-lg px-4">
        Search
      </Button>
    </form>
  )
}
