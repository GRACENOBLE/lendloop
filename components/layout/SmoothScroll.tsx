'use client'

import 'lenis/dist/lenis.css'
import { ReactLenis, useLenis } from 'lenis/react'
import { usePathname } from 'next/navigation'
import { useEffect, type ReactNode } from 'react'

/**
 * Lenis caches the page's scroll limit and re-measures it only on a debounced resize,
 * which keeps getting pushed back while Convex data, photos and fonts arrive. Until it
 * settles, scrolling stops short of the real bottom. Re-measure on the next frame after
 * any change in the page's height, and after every client-side navigation, since the
 * root instance outlives the page underneath it.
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
    observer.observe(document.body)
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
