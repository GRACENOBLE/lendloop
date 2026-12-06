import { useCallback, useSyncExternalStore } from 'react'

function subscribe(onChange: () => void) {
  window.addEventListener('scroll', onChange, { passive: true })
  return () => window.removeEventListener('scroll', onChange)
}

/**
 * Whether the window is scrolled more than `threshold` pixels down. Re-renders only when
 * that flips, not on every scroll event. On the server, and during hydration, the page is
 * taken to be at the top.
 */
export function useScrolled(threshold = 0): boolean {
  const getSnapshot = useCallback(() => window.scrollY > threshold, [threshold])
  return useSyncExternalStore(subscribe, getSnapshot, () => false)
}
