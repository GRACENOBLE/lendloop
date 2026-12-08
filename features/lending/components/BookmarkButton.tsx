'use client'

import { Bookmark01Icon } from '@hugeicons/core-free-icons'
import { useConvexAuth, useMutation, useQuery } from 'convex/react'
import type { OptimisticLocalStore } from 'convex/browser'
import { useRouter } from 'next/navigation'
import posthog from 'posthog-js'
import { toast } from 'sonner'
import { Icon } from '@/components/common/Icon'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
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
 * The Save toggle, pressed while the tool is saved: a filled bookmark icon with no
 * background, muted until saved. The UI says "Save" and "Saved items"; the code and the
 * database still call them bookmarks. Signed-out visitors are sent to sign in first, and
 * come back to the tool's page, which saves it for them. A tooltip names the action ("Save",
 * or "Remove from saved items"); it needs the TooltipProvider in app/providers.tsx.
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
      posthog.capture('bookmark_toggled', { saved: !bookmarked })
    } catch {
      toast.error(bookmarked ? "Couldn't remove it from your saved items. Try again." : "Couldn't save it. Try again.")
    }
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={`Save ${toolName}`}
          aria-pressed={bookmarked}
          disabled={isLoading}
          onClick={() => void toggle()}
          className={cn(
            // No box around the icon: the button is the icon's own size (a badge's height,
            // h-5) with no padding, so it lines up with the tags beside it. The invisible
            // ::after widens what a finger can hit.
            'group/bookmark relative flex size-5 shrink-0 items-center justify-center rounded-sm p-0 text-foreground outline-none after:absolute after:-inset-2 focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-60',
            className,
          )}
        >
          {/* The bookmark itself is filled, muted when not saved and solid once saved,
              inside its dark outline. */}
          <Icon
            icon={Bookmark01Icon}
            className="size-full transition-transform group-hover/bookmark:scale-110 [&_path]:fill-muted group-aria-pressed/bookmark:[&_path]:fill-current"
          />
        </button>
      </TooltipTrigger>
      <TooltipContent>{bookmarked ? 'Remove from saved items' : 'Save'}</TooltipContent>
    </Tooltip>
  )
}
