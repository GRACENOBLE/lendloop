'use client'

import { ArrowLeft02Icon, Clock01Icon, InboxIcon, PencilEdit02Icon, ShieldUserIcon } from '@hugeicons/core-free-icons'
import Link from 'next/link'
import { useState } from 'react'
import { Icon, type IconData } from '@/components/common/Icon'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/convex/_generated/api'
import { useBookmarkAfterSignIn } from '../hooks/useBookmarkAfterSignIn'
import { useSignedInQuery } from '../hooks/useSignedInQuery'
import type { Id } from '@/convex/_generated/dataModel'
import type { ToolDetail } from '@/convex/tools'
import { formatDateRange } from '../dates'
import { CATEGORY_LABELS, CONDITION_LABELS } from '../labels'
import { AvailabilityLabel, TrustedLenderBadge } from './Badges'
import { BookmarkButton } from './BookmarkButton'
import { BorrowForm } from './BorrowForm'
import { RemoveListingButton } from './RemoveListingButton'
import { ToolImage } from './ToolImage'
import { ToolNotFound } from './ToolNotFound'

/**
 * One tool, with the borrow form, the caller's pending request, or an owner note, and a
 * bookmark button on other people's tools. `?bookmark=1` bookmarks it after sign-in.
 * Edit and remove actions follow the server's `canEdit` / `canRemove`, not roles.
 * While a removal is under way the tool vanishing from the query is expected, so it keeps
 * showing the skeleton until `RemoveListingButton` navigates away.
 */
export function ToolDetailView({ toolId }: { toolId: Id<'tools'> }) {
  const tool = useSignedInQuery(api.tools.get, { toolId })
  const [leaving, setLeaving] = useState(false)
  // Not for your own listing: there is nothing to bookmark, and no button to show for it.
  useBookmarkAfterSignIn(toolId, tool && !tool.isMine ? tool.name : undefined)

  if (tool === undefined) return <ToolDetailSkeleton />
  if (tool === null) return leaving ? <ToolDetailSkeleton /> : <ToolNotFound />

  const removeCallbacks: RemoveCallbacks = {
    onRemoveStart: () => setLeaving(true),
    onRemoveFailed: () => setLeaving(false),
  }

  return (
    <div className="space-y-8">
      <BackToTools />
      <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
        {/* The name, lender and description sit under the photo rather than beside it, to save
            height. Side by side (lg), this column stays put while the form beside it scrolls:
            sticky in AppScroll, the page's scroller, at the page's own top gap (pt-2). */}
        <div data-part="photo-column" className="space-y-4 self-start lg:sticky lg:top-2">
          <div className="relative">
            <ToolImage
              src={tool.imageUrl}
              category={tool.category}
              alt={tool.name}
              className="rounded-2xl border"
              iconClassName="size-16"
            />
            {!tool.isMine && (
              <BookmarkButton toolId={tool._id} toolName={tool.name} className="absolute top-3 right-3 size-7" />
            )}
          </div>
          <div className="space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{tool.name}</h1>
            <p className="flex flex-wrap items-center gap-2 text-muted-foreground">
              <span>Lent by {tool.ownerName}</span>
              {tool.ownerTrusted && <TrustedLenderBadge />}
            </p>
          </div>
          <p className="leading-relaxed whitespace-pre-line">{tool.description}</p>
        </div>
        <div className="space-y-6">
          <dl className="grid grid-cols-3 gap-4 rounded-xl bg-muted/50 p-4 text-sm">
            <div className="space-y-0.5">
              <dt className="text-muted-foreground">Availability</dt>
              <dd className="font-medium">
                <AvailabilityLabel availability={tool.availability} className="flex" />
              </dd>
            </div>
            <div className="space-y-0.5">
              <dt className="text-muted-foreground">Category</dt>
              <dd className="font-medium">{CATEGORY_LABELS[tool.category]}</dd>
            </div>
            <div className="space-y-0.5">
              <dt className="text-muted-foreground">Condition</dt>
              <dd className="font-medium">{CONDITION_LABELS[tool.condition]}</dd>
            </div>
          </dl>
          <BorrowSection tool={tool} {...removeCallbacks} />
          {/* Allowed to remove it without owning it: an admin. They can still borrow it too. */}
          {tool.canRemove && !tool.canEdit && <AdminRemove tool={tool} {...removeCallbacks} />}
        </div>
      </div>
    </div>
  )
}

interface RemoveCallbacks {
  onRemoveStart: () => void
  onRemoveFailed: () => void
}

function BorrowSection({ tool, ...removeCallbacks }: { tool: ToolDetail } & RemoveCallbacks) {
  if (tool.isMine) {
    return (
      <div className="space-y-4">
        <Note icon={InboxIcon} title="This is your listing">
          Neighbors&apos; requests for it show up in{' '}
          <Link href="/incoming" className="font-medium text-foreground underline underline-offset-4">
            Incoming requests
          </Link>
          .
        </Note>
        {tool.canEdit && (
          <div className="flex flex-wrap gap-3">
            <Button asChild variant="outline">
              <Link href={`/listings/${tool._id}/edit`}>
                <Icon icon={PencilEdit02Icon} />
                Edit listing
              </Link>
            </Button>
            <RemoveListingButton tool={tool} {...removeCallbacks} />
          </div>
        )}
      </div>
    )
  }
  if (tool.myPendingRequest) {
    const { startDate, endDate } = tool.myPendingRequest
    return (
      <Note icon={Clock01Icon} title="Your request is pending">
        <span className="block font-medium text-foreground">{formatDateRange(startDate, endDate)}</span>
        The owner will approve or decline it. Follow it in{' '}
        <Link href="/requests" className="font-medium text-foreground underline underline-offset-4">
          My requests
        </Link>
        .
      </Note>
    )
  }
  return <BorrowForm toolId={tool._id} onLoan={tool.availability === 'on_loan'} />
}

function AdminRemove({ tool, ...removeCallbacks }: { tool: ToolDetail } & RemoveCallbacks) {
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-dashed p-5 sm:flex-row sm:items-center">
      <Icon icon={ShieldUserIcon} className="size-5 shrink-0 text-muted-foreground" />
      <p className="flex-1 text-sm text-muted-foreground">
        As an admin, you can take this listing off the board.
      </p>
      <RemoveListingButton tool={tool} {...removeCallbacks} />
    </div>
  )
}

function Note({
  icon,
  title,
  children,
}: {
  icon: IconData
  title: string
  children: React.ReactNode
}) {
  return (
    // A muted panel with no outline, like the borrow form it stands in for.
    <div data-part="note" className="flex gap-4 rounded-2xl bg-muted p-5 sm:p-6">
      <Icon icon={icon} className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
      <div className="space-y-1">
        <p className="font-medium">{title}</p>
        <p className="text-sm text-muted-foreground">{children}</p>
      </div>
    </div>
  )
}

/** Phones only: from md up the sidebar, with Tools in it, is always on screen. */
function BackToTools() {
  return (
    <Link
      href="/tools"
      className="inline-flex items-center gap-1.5 md:hidden text-sm text-muted-foreground transition-colors hover:text-foreground"
    >
      <Icon icon={ArrowLeft02Icon} className="size-4" />
      Tools
    </Link>
  )
}

function ToolDetailSkeleton() {
  return (
    <div data-testid="tool-detail-skeleton" aria-busy="true" className="space-y-8">
      <Skeleton className="h-4 w-16 md:hidden" />
      <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
        <div className="space-y-4">
          <Skeleton className="aspect-[4/3] rounded-2xl" />
          <div className="space-y-2">
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-4 w-1/3" />
          </div>
          <Skeleton className="h-12 w-full" />
        </div>
        <div className="space-y-6">
          <Skeleton className="h-[4.25rem] rounded-xl" />
          <Skeleton className="h-80 rounded-2xl" />
        </div>
      </div>
    </div>
  )
}
