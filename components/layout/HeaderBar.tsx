'use client'

import type { ReactNode } from 'react'
import Container from '@/components/common/container'
import { useScrolled } from '@/lib/useScrolled'
import { cn } from '@/lib/utils'

/**
 * The sticky bar of the home page header: a panel 0.5rem from the top of the page, rounded
 * like the tool cards and as wide as the page's content (inside the page Container). At the
 * top of the page the panel is see-through over the hero, which runs up under it, so the logo
 * and buttons share the hero with its glyph pattern. Once the page scrolls it fills with the
 * hero's color (bg-muted) and floats over the content. Its contents never move. Lay the
 * children out in a row; the panel is a flex row of height h-14. A client component only
 * because it watches the scroll.
 */
export function HeaderBar({ children }: { children: ReactNode }) {
  const scrolled = useScrolled()
  return (
    <header data-scrolled={scrolled} className="sticky top-0 z-50 w-full pt-2 text-foreground">
      <Container className="sm:px-8">
        <div
          className={cn(
            'flex h-14 items-center gap-3 rounded-xl px-4 transition-colors duration-300',
            scrolled ? 'bg-muted' : 'bg-transparent',
          )}
        >
          {children}
        </div>
      </Container>
    </header>
  )
}
