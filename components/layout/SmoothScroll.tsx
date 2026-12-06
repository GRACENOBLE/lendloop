'use client'

import 'lenis/dist/lenis.css'
import { ReactLenis, useLenis } from 'lenis/react'
import { usePathname } from 'next/navigation'
import { useEffect, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** What to watch for a change in how far an instance scrolls. */
function measuredElements(lenis: NonNullable<ReturnType<typeof useLenis>>): Element[] {
  const { wrapper, content } = lenis.options
  // The root instance's content is <html>, which the layout pins to the viewport, so it
  // never resizes; <body> grows with the page.
  if (content === document.documentElement) return [document.body]
  return [content, wrapper].filter((el): el is HTMLElement => el instanceof HTMLElement)
}

/**
 * Lenis caches its scroll limit and re-measures it only on a debounced resize, which
 * keeps getting pushed back while Convex data, photos and fonts arrive. Until it settles,
 * scrolling stops short of the real bottom. Re-measure on the next frame after any change
 * in the content's height (and the scroll area's own, for an instance on an element), and
 * after every client-side navigation, since an instance outlives the page underneath it.
 * It works on whichever instance it sits in: the root, or a nested ReactLenis.
 */
function LenisHeightSync() {
  const lenis = useLenis()
  const pathname = usePathname()

  // pathname is a dependency so the sync re-runs on navigation.
  useEffect(() => {
    if (!lenis) return
    let frame = 0
    const resize = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => lenis.resize())
    }
    const observer = new ResizeObserver(resize)
    for (const element of measuredElements(lenis)) observer.observe(element)
    resize()
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [lenis, pathname])

  return null
}

/**
 * Radix dialogs, sheets, selects and dropdowns lock the page by setting
 * `data-scroll-locked` on <body>. Lenis drives the wheel itself, so that lock alone
 * would not stop the page moving underneath them: pause Lenis while it is set.
 */
function LenisScrollLockSync() {
  const lenis = useLenis()

  useEffect(() => {
    if (!lenis) return
    const sync = () => {
      if (document.body.hasAttribute('data-scroll-locked')) lenis.stop()
      else lenis.start()
    }
    const observer = new MutationObserver(sync)
    observer.observe(document.body, { attributes: true, attributeFilter: ['data-scroll-locked'] })
    sync()
    return () => {
      observer.disconnect()
      lenis.start()
    }
  }, [lenis])

  return null
}

/**
 * Smooth wheel scrolling for the whole app (Lenis on the window). Touch keeps native
 * scrolling, visitors who ask for reduced motion keep native wheel scrolling (Lenis's
 * `respectReducedMotion`, on by default), and nested scrollers such as the dashboard
 * sidebar, dialogs and select lists scroll natively.
 */
export function SmoothScroll({ children }: { children: ReactNode }) {
  return (
    <ReactLenis root options={{ lerp: 0.1, allowNestedScroll: true }}>
      <LenisHeightSync />
      <LenisScrollLockSync />
      {children}
    </ReactLenis>
  )
}

/**
 * The signed-in pages' scroll area: the content of the inset card, under its header (see
 * app/(dashboard)/layout.tsx). The document there doesn't scroll, so the root instance has
 * nothing to drive; this is a Lenis instance of its own on the area, with the same height
 * sync and dialog pause. Lenis marks the wheel events a nested instance uses, so the root
 * leaves them alone.
 *
 * Paused, Lenis sets `overflow: clip` on its element (lenis.css, `.lenis-stopped`). That
 * stops the area being a scroll container, so while a menu or dialog is open it shows
 * its top, and jumps back on close. `overflow: hidden` blocks scrolling just the same but
 * keeps the position; it needs `!` because lenis.css is unlayered and beats Tailwind.
 *
 * Lenis's content element (`*:`, its only child) is at least as tall as the area and a
 * flex column, so a page can fill the height (`flex-1`) and center something in it.
 * Pages that don't stack from the top as before.
 */
export function AppScroll({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <ReactLenis
      options={{ lerp: 0.1, allowNestedScroll: true }}
      data-app-scroll=""
      className={cn(
        'min-h-0 overflow-y-auto overscroll-contain *:flex *:min-h-full *:flex-col [&.lenis-stopped]:overflow-hidden!',
        className,
      )}
    >
      <LenisHeightSync />
      <LenisScrollLockSync />
      {children}
    </ReactLenis>
  )
}
