import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * A signed-in page's content area, inside the layout's card. Its sides match the top bar's
 * (px-4), so content lines up with the toggle and the search, and the top gap is small,
 * since the bar above already spaces it.
 */
export function PageContainer({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('mx-auto w-full max-w-6xl space-y-8 px-4 pt-2 pb-8 sm:pb-10', className)}>{children}</div>
}

interface PageHeaderProps {
  title: string
  description?: string
  action?: ReactNode
}

export function PageHeader({ title, description, action }: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        {description && <p className="text-muted-foreground">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}
