'use client'

import { useConvexAuth, useMutation } from 'convex/react'
import { parseAsStringLiteral, useQueryState } from 'nuqs'
import { useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { api } from '@/convex/_generated/api'
import type { Id } from '@/convex/_generated/dataModel'
import { BOOKMARK_PARAM } from '../bookmarks'

/**
 * Finishes a bookmark a signed-out visitor asked for: BookmarkButton sent them through
 * sign-in back to the tool's page with `?bookmark=1`. Once Convex sees the sign-in (and
 * the tool has loaded, giving its name), this bookmarks the tool once and drops the
 * parameter, so a reload or the back button doesn't repeat it.
 */
export function useBookmarkAfterSignIn(toolId: Id<'tools'>, toolName: string | undefined) {
  const [requested, setRequested] = useQueryState(BOOKMARK_PARAM, parseAsStringLiteral(['1']))
  const { isAuthenticated } = useConvexAuth()
  const add = useMutation(api.bookmarks.add)
  const started = useRef(false)

  useEffect(() => {
    if (!requested || !isAuthenticated || toolName === undefined || started.current) return
    started.current = true
    add({ toolId })
      .then(() => toast.success(`Bookmarked ${toolName}`))
      .catch(() => toast.error("Couldn't bookmark it. Use the bookmark button to try again."))
      .finally(() => void setRequested(null, { history: 'replace' }))
  }, [requested, isAuthenticated, toolName, toolId, add, setRequested])
}
