/** Where people land after signing in or up when nothing else was asked for. */
export const DEFAULT_REDIRECT = '/tools'

/** Pages that must never be a destination: going back to them would loop. */
const AUTH_PATHS = ['/login', '/register', '/sso-callback']

/**
 * Turns a `redirect_url` into a same-origin path (with its query and hash) that is safe to
 * navigate to, or `/tools` when it is missing, unparseable, on another origin, not a web
 * URL (`javascript:`, `data:`…), protocol-relative, or one of the sign-in pages.
 *
 * Accepts both absolute same-origin URLs (what `auth.protect()` and `signInToBookmarkUrl`
 * send) and relative paths.
 */
export function safeRedirect(redirectUrl: string | null | undefined, origin: string): string {
  const value = redirectUrl?.trim()
  if (!value) return DEFAULT_REDIRECT
  // `//host` and `\\host` are read as another host by browsers.
  if (/^[\\/]{2}/.test(value)) return DEFAULT_REDIRECT

  let base: URL
  let url: URL
  try {
    base = new URL(origin)
    url = new URL(value, base)
  } catch {
    return DEFAULT_REDIRECT
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return DEFAULT_REDIRECT
  if (url.origin !== base.origin) return DEFAULT_REDIRECT

  // A same-origin URL whose path starts `//` would turn protocol-relative once it is a path.
  if (url.pathname.startsWith('//')) return DEFAULT_REDIRECT
  if (AUTH_PATHS.some((path) => url.pathname === path || url.pathname.startsWith(`${path}/`))) {
    return DEFAULT_REDIRECT
  }
  return `${url.pathname}${url.search}${url.hash}`
}

/**
 * A link to an auth page (`/login`, `/register`, `/sso-callback`) that returns to
 * `destination` afterwards. The default destination is left out to keep the URL clean.
 */
export function authHref(path: string, destination: string): string {
  if (destination === DEFAULT_REDIRECT) return path
  return `${path}?redirect_url=${encodeURIComponent(destination)}`
}
