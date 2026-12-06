'use client'

import { FilterHorizontalIcon } from '@hugeicons/core-free-icons'
import { Icon } from '@/components/common/Icon'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { ToolCategory } from '@/convex/tools'
import { cn } from '@/lib/utils'
import { CATEGORIES, CATEGORY_ICONS, CATEGORY_LABELS } from '../labels'

interface CategoryFilterProps {
  selected: readonly ToolCategory[]
  onToggle: (category: ToolCategory) => void
  onClear: () => void
  className?: string
}

/**
 * A filter button that opens a menu of categories to tick, any number of them. A badge
 * on the button counts the picks. Ticking keeps the menu open for the next one.
 */
export function CategoryFilter({ selected, onToggle, onClear, className }: CategoryFilterProps) {
  const count = selected.length

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={count ? `Filter by category, ${count} selected` : 'Filter by category'}
        className={cn(
          'relative flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground transition-colors outline-none hover:bg-foreground/8 focus-visible:ring-2 focus-visible:ring-ring/50 data-[state=open]:bg-foreground/8',
          className,
        )}
      >
        <Icon icon={FilterHorizontalIcon} className="size-4" />
        {count > 0 && (
          <span
            data-testid="filter-count"
            aria-hidden="true"
            className="absolute -top-1.5 -right-1.5 flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-primary px-1 text-[0.6875rem] leading-none font-semibold text-primary-foreground tabular-nums ring-2 ring-background"
          >
            {count}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>Categories</DropdownMenuLabel>
        {CATEGORIES.map((category) => (
          <DropdownMenuCheckboxItem
            key={category}
            checked={selected.includes(category)}
            onCheckedChange={() => onToggle(category)}
            // Keep the menu open so several can be ticked in a row.
            onSelect={(event) => event.preventDefault()}
            className="gap-2"
          >
            <Icon icon={CATEGORY_ICONS[category]} className="text-muted-foreground" />
            {CATEGORY_LABELS[category]}
          </DropdownMenuCheckboxItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={count === 0} onSelect={onClear}>
          Clear filters
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
