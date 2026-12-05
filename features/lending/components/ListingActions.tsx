'use client'

import { Delete02Icon, Edit02Icon } from '@hugeicons/core-free-icons'
import { useMutation } from 'convex/react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'sonner'
import { Icon } from '@/components/common/Icon'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { api } from '@/convex/_generated/api'
import type { ToolDetail } from '@/convex/tools'
import { errorMessage } from '../errors'

/**
 * Edit and Remove on a tool's page. The owner gets both; an admin gets Remove on anyone's
 * listing. Others see nothing. This only hides buttons: `tools.update` and `tools.remove`
 * check the caller themselves.
 */
export function ListingActions({ tool }: { tool: ToolDetail }) {
  const router = useRouter()
  const remove = useMutation(api.tools.remove)
  const [open, setOpen] = useState(false)
  const [removing, setRemoving] = useState(false)

  if (!tool.isMine && !tool.canRemove) return null

  async function handleRemove() {
    setRemoving(true)
    try {
      await remove({ toolId: tool._id })
      toast.success(`${tool.name} was removed.`)
      setOpen(false)
      router.push(tool.isMine ? '/listings' : '/tools')
    } catch (err) {
      toast.error(errorMessage(err, "Couldn't remove this listing. Please try again."))
    } finally {
      setRemoving(false)
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      {tool.isMine && (
        <Button asChild variant="outline">
          <Link href={`/listings/${tool._id}/edit`}>
            <Icon icon={Edit02Icon} />
            Edit listing
          </Link>
        </Button>
      )}
      {tool.canRemove && (
        <AlertDialog open={open} onOpenChange={setOpen}>
          <AlertDialogTrigger asChild>
            <Button variant="ghost" className="text-destructive hover:bg-destructive/10 hover:text-destructive">
              <Icon icon={Delete02Icon} />
              Remove listing
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Remove {tool.name}?</AlertDialogTitle>
              <AlertDialogDescription>
                {tool.isMine
                  ? 'It comes off the board, with its requests and bookmarks. This can’t be undone.'
                  : `You’re removing ${tool.ownerName}’s listing as an admin. It comes off the board, with its loans, requests and bookmarks. This can’t be undone.`}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={removing}>Keep it</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                disabled={removing}
                onClick={(event) => {
                  // Stay open until the mutation settles, so a failure can be retried.
                  event.preventDefault()
                  void handleRemove()
                }}
              >
                {removing ? 'Removing…' : 'Remove'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  )
}
