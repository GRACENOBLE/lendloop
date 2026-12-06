import type { ReactNode } from 'react'
import { Skeleton } from '@/components/ui/skeleton'

/**
 * Loans and requests as a list (My requests, Incoming requests, All loans). Each row is its
 * own muted panel with no outline, a small gap apart; the pages give their rows padding.
 * The list caps its own width (max-w-4xl, centered), so its pages don't: their empty
 * states fill the page like everywhere else.
 */
export function RequestList({ children }: { children: ReactNode }) {
  return <ul className="mx-auto flex w-full max-w-4xl flex-col gap-2 *:rounded-2xl *:bg-muted">{children}</ul>
}

/** The list's shape while loading: muted rows, their placeholders white on them. */
export function RequestListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div data-testid="request-list-skeleton" aria-busy="true" className="mx-auto flex w-full max-w-4xl flex-col gap-2">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-4 rounded-2xl bg-muted p-4">
          <Skeleton className="size-14 rounded-lg bg-background" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-1/3 bg-background" />
            <Skeleton className="h-3 w-1/4 bg-background" />
          </div>
          <Skeleton className="h-5 w-16 rounded-full bg-background" />
        </div>
      ))}
    </div>
  )
}
