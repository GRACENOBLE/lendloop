import type { Id } from '@/convex/_generated/dataModel'

/** `?bookmark=1` on a tool's page bookmarks it once the visitor is signed in. */
export const BOOKMARK_PARAM = 'bookmark'

/**
 * Where a signed-out visitor goes when they try to bookmark a tool: the sign-in page,
 * which then returns them to the tool's page with `?bookmark=1`. `redirect_url` is
 * absolute, like the one the sign-in gate in proxy.ts produces.
 */
export function signInToBookmarkUrl(toolId: Id<'tools'>, origin: string): string {
  const back = `${origin}/tools/${toolId}?${BOOKMARK_PARAM}=1`
  return `/login?redirect_url=${encodeURIComponent(back)}`
}
