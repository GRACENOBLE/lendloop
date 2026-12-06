import { ArrowRight01Icon, GridViewIcon } from '@hugeicons/core-free-icons'
import { Icon, type IconData } from '@/components/common/Icon'
import type { CategoryCounts, ToolCategory } from '@/convex/tools'
import { cn } from '@/lib/utils'
import { CATEGORIES, CATEGORY_ICONS, CATEGORY_LABELS } from '../labels'

interface CategoryNavProps {
  value: ToolCategory | null
  onChange: (category: ToolCategory | null) => void
  /** Available tools per category; the counts are left out while undefined. */
  counts?: CategoryCounts
  className?: string
}

interface Item {
  value: ToolCategory | null
  label: string
  icon: IconData
  count: number | undefined
}

/**
 * "All tools" plus one entry per category. A scrolling row of chips on small screens,
 * a list with icons and counts in a sidebar from `lg` up. The selected entry is pressed.
 */
export function CategoryNav({ value, onChange, counts, className }: CategoryNavProps) {
  const items: Item[] = [
    { value: null, label: 'All tools', icon: GridViewIcon, count: counts?.total },
    ...CATEGORIES.map((category) => ({
      value: category,
      label: CATEGORY_LABELS[category],
      icon: CATEGORY_ICONS[category],
      count: counts?.byCategory[category],
    })),
  ]

  return (
    <div role="group" aria-label="Categories" className={className}>
      <ul className="relative -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:rounded-xl lg:bg-muted lg:p-1.5">
        {items.map(({ value: itemValue, label, icon, count }) => (
          <li key={label} className="shrink-0">
            <button
              type="button"
              aria-pressed={itemValue === value}
              onClick={() => onChange(itemValue)}
              className={cn(
                'group flex w-full items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm whitespace-nowrap transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50',
                'aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground',
                // From lg the list sits on a muted panel: rows lighten on hover, and the
                // selected row is lifted onto the page background.
                'lg:gap-3 lg:rounded-lg lg:border-0 lg:px-2 lg:py-2 lg:text-left lg:hover:bg-background/60',
                'lg:aria-pressed:bg-background lg:aria-pressed:text-foreground lg:aria-pressed:hover:bg-background',
              )}
            >
              <span className="hidden size-9 shrink-0 items-center justify-center rounded-lg bg-background text-muted-foreground group-aria-pressed:bg-muted group-aria-pressed:text-foreground lg:flex">
                <Icon icon={icon} className="size-4" />
              </span>
              <span className="min-w-0 flex-1 lg:flex lg:flex-col">
                <span className="font-medium">{label}</span>
                {count !== undefined && (
                  <span className="ml-1.5 opacity-70 lg:ml-0 lg:text-xs lg:text-muted-foreground lg:opacity-100">
                    {count}
                    <span className="sr-only lg:not-sr-only"> available</span>
                  </span>
                )}
              </span>
              <Icon icon={ArrowRight01Icon} className="hidden size-4 shrink-0 text-muted-foreground lg:block" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
