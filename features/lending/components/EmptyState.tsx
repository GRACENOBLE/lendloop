import { Icon, type IconData } from '@/components/common/Icon'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface EmptyStateProps {
  icon: IconData
  title: string
  description?: string
  action?: ReactNode
  className?: string
}

/**
 * A dashed box with an icon, a title, and an optional description and action. In a flex
 * column with room to spare, like a PageContainer with `fill`, the box grows to fill it
 * (flex-1) and centers its contents.
 */
export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-16 text-center', className)}>
      <div className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Icon icon={icon} className="size-5" />
      </div>
      <p className="mt-4 font-medium">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}
