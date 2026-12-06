'use client'

import type { ReactNode } from 'react'
import { useScrolled } from '@/lib/useScrolled'
import { cn } from '@/lib/utils'

/**
 * The sticky bar of the home page header. At the top of the page it is see-through, so the
 * hero's glyph pattern, which runs up under it, shows behind the logo and buttons. Once the
 * page scrolls it fades to the solid band color, so it stays readable over the content.
 * A client component only because it watches the scroll position.
 */
export function HeaderBar({ children }: { children: ReactNode }) {
  const scrolled = useScrolled()
  return (
    <header
      data-scrolled={scrolled}
      className={cn(
        'sticky top-0 z-50 w-full text-primary-foreground transition-colors duration-300',
        scrolled ? 'bg-primary' : 'bg-transparent',
      )}
    >
      {children}
    </header>
  )
}
