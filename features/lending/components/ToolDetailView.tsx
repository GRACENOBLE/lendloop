'use client'

import { ArrowLeft02Icon, Clock01Icon, InboxIcon } from '@hugeicons/core-free-icons'
import Link from 'next/link'
import { Icon, type IconData } from '@/components/common/Icon'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/convex/_generated/api'
import { useBookmarkAfterSignIn } from '../hooks/useBookmarkAfterSignIn'
import { useSignedInQuery } from '../hooks/useSignedInQuery'
import type { Id } from '@/convex/_generated/dataModel'
import type { ToolDetail } from '@/convex/tools'
import { formatDateRange } from '../dates'
import { CATEGORY_LABELS, CONDITION_LABELS } from '../labels'
import { AvailabilityBadge, TrustedLenderBadge } from './Badges'
import { BookmarkButton } from './BookmarkButton'
import { BorrowForm } from './BorrowForm'
import { ListingActions } from './ListingActions'
import { ToolImage } from './ToolImage'
import { ToolNotFound } from './ToolNotFound'

/**
 * One tool, with the borrow form, the caller's pending request, or an owner note, and a
 * bookmark button on other people's tools. `?bookmark=1` bookmarks it after sign-in.
 * Its owner can edit or remove it, and an admin remove it (`ListingActions`).
 */
export function ToolDetailView({ toolId }: { toolId: Id<'tools'> }) {
  const tool = useSignedInQuery(api.tools.get, { toolId })
  // Not for your own listing: there is nothing to bookmark, and no button to show for it.
  useBookmarkAfterSignIn(toolId, tool && !tool.isMine ? tool.name : undefined)

  if (tool === undefined) return <ToolDetailSkeleton />
  if (tool === null) return <ToolNotFound />

  return (
    <div className="space-y-8">
      <BackToBoard />
      <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
        <div className="relative self-start">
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
        <div className="space-y-6">
          <div className="space-y-3">
            <AvailabilityBadge availability={tool.availability} />
            <h1 className="text-3xl font-semibold tracking-tight">{tool.name}</h1>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-muted-foreground">Lent by {tool.ownerName}</p>
              {tool.ownerTrusted && <TrustedLenderBadge />}
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-4 rounded-xl bg-muted/50 p-4 text-sm">
            <div className="space-y-0.5">
              <dt className="text-muted-foreground">Category</dt>
              <dd className="font-medium">{CATEGORY_LABELS[tool.category]}</dd>
            </div>
            <div className="space-y-0.5">
              <dt className="text-muted-foreground">Condition</dt>
              <dd className="font-medium">{CONDITION_LABELS[tool.condition]}</dd>
            </div>
          </dl>
          <p className="leading-relaxed whitespace-pre-line">{tool.description}</p>
          <BorrowSection tool={tool} />
          <ListingActions tool={tool} />
        </div>
      </div>
    </div>
  )
}

function BorrowSection({ tool }: { tool: ToolDetail }) {
  if (tool.isMine) {
    return (
      <Note icon={InboxIcon} title="This is your listing">
        Neighbors&apos; requests for it show up in{' '}
        <Link href="/incoming" className="font-medium text-foreground underline underline-offset-4">
          Incoming requests
        </Link>
        .
      </Note>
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
    <div className="flex gap-4 rounded-2xl border bg-card p-5">
      <Icon icon={icon} className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
      <div className="space-y-1">
        <p className="font-medium">{title}</p>
        <p className="text-sm text-muted-foreground">{children}</p>
      </div>
    </div>
  )
}

function BackToBoard() {
  return (
    <Link
      href="/tools"
      className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
    >
      <Icon icon={ArrowLeft02Icon} className="size-4" />
      Board
    </Link>
  )
}

function ToolDetailSkeleton() {
  return (
    <div data-testid="tool-detail-skeleton" aria-busy="true" className="space-y-8">
      <Skeleton className="h-4 w-16" />
      <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
        <Skeleton className="aspect-[4/3] rounded-2xl" />
        <div className="space-y-4">
          <Skeleton className="h-5 w-20" />
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-20 w-full" />
        </div>
      </div>
    </div>
  )
}
