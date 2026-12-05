import { Button } from '@/components/ui/button'
import type { ToolCategory } from '@/convex/tools'
import { cn } from '@/lib/utils'
import { CATEGORIES, CATEGORY_LABELS } from '../labels'

interface CategoryFilterProps {
  value: ToolCategory | null
  onChange: (category: ToolCategory | null) => void
  className?: string
}

/** "All" plus one chip per category; the selected chip is pressed. */
export function CategoryFilter({ value, onChange, className }: CategoryFilterProps) {
  const options: { value: ToolCategory | null; label: string }[] = [
    { value: null, label: 'All' },
    ...CATEGORIES.map((category) => ({ value: category, label: CATEGORY_LABELS[category] })),
  ]
  return (
    <div role="group" aria-label="Filter by category" className={cn('flex flex-wrap gap-2', className)}>
      {options.map((option) => {
        const pressed = option.value === value
        return (
          <Button
            key={option.label}
            type="button"
            size="sm"
            variant={pressed ? 'default' : 'outline'}
            aria-pressed={pressed}
            onClick={() => onChange(option.value)}
            className="rounded-full px-3"
          >
            {option.label}
          </Button>
        )
      })}
    </div>
  )
}
