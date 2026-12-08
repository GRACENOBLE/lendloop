'use client'

import { Delete02Icon } from '@hugeicons/core-free-icons'
import { useMutation } from 'convex/react'
import { useRouter } from 'next/navigation'
import posthog from 'posthog-js'
import { useState } from 'react'
import { toast } from 'sonner'
import { Icon } from '@/components/common/Icon'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { api } from '@/convex/_generated/api'
import type { ToolDetail } from '@/convex/tools'
import { errorMessage } from '../errors'

interface RemoveListingButtonProps {
  tool: Pick<ToolDetail, '_id' | 'name' | 'ownerName' | 'canEdit' | 'canRemove'>
  className?: string
  /** Called just before `tools.remove` runs, e.g. so the page can stop showing the tool. */
  onRemoveStart?: () => void
  /** Called when `tools.remove` throws, after `onRemoveStart`. */
  onRemoveFailed?: () => void
}

/**
 * Takes a listing off the board after a confirmation dialog (`tools.remove`). Shown only
 * with `canRemove`. The owner (`canEdit`) deletes their own listing and goes back to My
 * listings; anyone else allowed to remove it is an admin, who is told so and goes back
 * to the board. The server decides who may, and refuses an owner while the tool is on
 * loan; that message shows in a toast.
 *
 * Convex drops the tool from its queries before the mutation's promise resolves, so the
 * page around this button sees the tool vanish before we navigate. `onRemoveStart` /
 * `onRemoveFailed` let it tell that apart from a tool that never existed.
 */
export function RemoveListingButton({
  tool,
  className,
  onRemoveStart,
  onRemoveFailed,
}: RemoveListingButtonProps) {
  const router = useRouter()
  const remove = useMutation(api.tools.remove)
  const [open, setOpen] = useState(false)
  const [isRemoving, setIsRemoving] = useState(false)

  if (!tool.canRemove) return null
  const asOwner = tool.canEdit
  const action = asOwner ? 'Delete listing' : 'Remove listing'

  async function confirm() {
    setIsRemoving(true)
    onRemoveStart?.()
    try {
      await remove({ toolId: tool._id })
      posthog.capture('listing_removed', { actor_role: asOwner ? 'owner' : 'admin' })
      toast.success(`${tool.name} was ${asOwner ? 'deleted' : 'removed'}.`)
      setOpen(false)
      router.push(asOwner ? '/listings' : '/tools')
    } catch (err) {
      onRemoveFailed?.()
      toast.error(errorMessage(err, `Couldn't ${asOwner ? 'delete' : 'remove'} the listing. Please try again.`))
      setOpen(false)
    } finally {
      setIsRemoving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !isRemoving && setOpen(next)}>
      <DialogTrigger asChild>
        <Button variant="destructive" className={className}>
          <Icon icon={Delete02Icon} />
          {action}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {asOwner ? 'Delete' : 'Remove'} {tool.name}?
          </DialogTitle>
          <DialogDescription>
            {asOwner
              ? "It comes off the board for good, and any pending requests for it are declined. This can't be undone."
              : `You're removing ${tool.ownerName}'s listing as an admin. It comes off the board for good, and any pending requests for it are declined.`}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={isRemoving}>
              Cancel
            </Button>
          </DialogClose>
          <Button variant="destructive" disabled={isRemoving} onClick={confirm}>
            {isRemoving ? (asOwner ? 'Deleting…' : 'Removing…') : action}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
