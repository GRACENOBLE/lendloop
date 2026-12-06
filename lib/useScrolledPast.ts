'use client'

import { useEffect, useState } from 'react'

/**
 * Whether the element matching `selector` has scrolled up out of view, behind a sticky
 * header `offsetRem` tall. False while it shows, while it is still below (not yet scrolled
 * to), and when there is no such element (or no IntersectionObserver, as in jsdom). Watches with an IntersectionObserver, so it
 * re-renders only when that flips, not on every scroll.
 */
export function useScrolledPast(selector: string, offsetRem: number): boolean {
  const [past, setPast] = useState(false)

  useEffect(() => {
    const target = document.querySelector(selector)
    if (!target || typeof IntersectionObserver === 'undefined') return
    const rootFont = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
    const offset = Math.round(offsetRem * rootFont)
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry) setPast(!entry.isIntersecting && entry.boundingClientRect.top < offset)
      },
      { rootMargin: `-${offset}px 0px 0px 0px` },
    )
    observer.observe(target)
    return () => observer.disconnect()
  }, [selector, offsetRem])

  return past
}
