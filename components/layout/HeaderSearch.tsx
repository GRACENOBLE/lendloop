'use client'

import { Suspense } from 'react'
import { ToolSearchCombobox } from '@/features/lending/components/ToolSearchCombobox'
import { useScrolledPast } from '@/lib/useScrolledPast'
import { cn } from '@/lib/utils'

/**
 * The home header's search, in its middle: the dashboard's combobox, shown once the hero's
 * search (`data-slot="hero-search"`) has scrolled up behind the header (pt-2 + h-14, 4rem),
 * so there is always a search at hand. Until then it is invisible and out of reach (inert),
 * and it fades in and out. From md up only: on phones the header has no room for it. Both
 * boxes show the same `?q=`.
 */
export function HeaderSearch() {
  const past = useScrolledPast('[data-slot="hero-search"]', 4)
  return (
    <div
      data-testid="header-search"
      inert={!past}
      aria-hidden={past ? undefined : true}
      className={cn(
        'w-full transition-opacity duration-200 max-md:hidden',
        past ? 'opacity-100' : 'pointer-events-none opacity-0',
      )}
    >
      {/* It reads ?q= from the URL, which needs a Suspense boundary. */}
      <Suspense fallback={<div className="h-9 w-full rounded-lg bg-background" />}>
        {/* White: by the time it shows, the page has scrolled and the header is muted. */}
        <ToolSearchCombobox surface="white" />
      </Suspense>
    </div>
  )
}
