'use client'

import { Bookmark01Icon } from '@hugeicons/core-free-icons'
import { useConvexAuth, useMutation, useQuery } from 'convex/react'
import type { OptimisticLocalStore } from 'convex/browser'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Icon } from '@/components/common/Icon'
import { api } from '@/convex/_generated/api'
import type { Id } from '@/convex/_generated/dataModel'
import { cn } from '@/lib/utils'
import { signInToBookmarkUrl } from '../bookmarks'

/** Shows the change in `bookmarks.myBookmarkIds` right away, before the server confirms it. */
function setBookmarked(store: OptimisticLocalStore, toolId: Id<'tools'>, bookmarked: boolean) {
  const ids = store.getQuery(api.bookmarks.myBookmarkIds, {})
  if (ids === undefined) return
  const others = ids.filter((id) => id !== toolId)
  store.setQuery(api.bookmarks.myBookmarkIds, {}, bookmarked ? [toolId, ...others] : others)
}

interface BookmarkButtonProps {
  toolId: Id<'tools'>
  toolName: string
  className?: string
}

/**
 * A round bookmark toggle, pressed while the tool is bookmarked. Signed-out visitors are
 * sent to sign in first, and come back to the tool's page, which bookmarks it for them.
 */
export function BookmarkButton({ toolId, toolName, className }: BookmarkButtonProps) {
  const { isLoading, isAuthenticated } = useConvexAuth()
  const ids = useQuery(api.bookmarks.myBookmarkIds, isAuthenticated ? {} : 'skip')
  const add = useMutation(api.bookmarks.add).withOptimisticUpdate((store, args) =>
    setBookmarked(store, args.toolId, true),
  )
  const remove = useMutation(api.bookmarks.remove).withOptimisticUpdate((store, args) =>
    setBookmarked(store, args.toolId, false),
  )
  const router = useRouter()
  const bookmarked = ids?.includes(toolId) ?? false

  async function toggle() {
    if (!isAuthenticated) {
      router.push(signInToBookmarkUrl(toolId, window.location.origin))
      return
    }
    try {
      await (bookmarked ? remove : add)({ toolId })
    } catch {
      toast.error(bookmarked ? "Couldn't remove the bookmark. Try again." : "Couldn't bookmark it. Try again.")
    }
  }

  return (
    <button
      type="button"
      aria-label={`Bookmark ${toolName}`}
      aria-pressed={bookmarked}
      disabled={isLoading}
      onClick={() => void toggle()}
      className={cn(
        'group/bookmark flex size-8 items-center justify-center rounded-full bg-background/85 text-foreground backdrop-blur-sm transition-colors outline-none hover:bg-background focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60',
        className,
      )}
    >
      <Icon icon={Bookmark01Icon} className="size-4 group-aria-pressed/bookmark:[&_path]:fill-current" />
    </button>
  )
}
