import * as React from "react"

const MOBILE_BREAKPOINT = 768

function subscribe(onChange: () => void) {
  const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`)
  mql.addEventListener("change", onChange)
  return () => mql.removeEventListener("change", onChange)
}

/**
 * Whether the window is narrower than the md breakpoint. The server can't know, so it
 * (and hydration) answers false, and React re-renders with the real width straight
 * after. Reading the width during the first render instead made phones hydrate the
 * sidebar's sheet over the server's desktop markup, a hydration error.
 */
export function useIsMobile() {
  return React.useSyncExternalStore(
    subscribe,
    () => window.innerWidth < MOBILE_BREAKPOINT,
    () => false,
  )
}
