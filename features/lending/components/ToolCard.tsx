import Link from 'next/link'
import type { ReactNode } from 'react'
import { Badge } from '@/components/ui/badge'
import type { PublicTool } from '@/convex/tools'
import type { Availability } from '../labels'
import { AvailabilityBadge } from './Badges'
import { ToolImage } from './ToolImage'

const ON_PHOTO = 'border-transparent bg-background/90 text-foreground shadow-sm backdrop-blur-sm'

interface ToolCardProps {
  tool: PublicTool
  /** Omitted on the public feed, which only lists available tools. */
  availability?: Availability
  isMine?: boolean
  /** A control at the end of the title row, such as a BookmarkButton. */
  action?: ReactNode
  children?: ReactNode
}

/**
 * A tool in a grid: the photo in a rounded tile with the name under it, and no card around
 * them. "Yours" (on my own tools) sits over the photo's top-left corner, availability over
 * its top-right, and `action` at the end of the name's row. The name is the link to the
 * tool's page; its ::after stretches over the whole card, so the photo is clickable too.
 * `action` sits beside the link rather than in it, since a button can't go inside a link,
 * and above the stretched area (z-10) so it gets its own clicks.
 */
export function ToolCard({
  tool,
  availability,
  isMine = false,
  action,
  children,
}: ToolCardProps) {
  return (
    <article className="group relative flex flex-col gap-2.5">
      <div className="relative overflow-hidden rounded-xl bg-muted">
        {/* The name under the photo names it, so the photo itself is left unnamed. */}
        <ToolImage
          src={tool.imageUrl}
          category={tool.category}
          alt=""
          className="aspect-square transition-transform duration-300 group-hover:scale-[1.03]"
        />
        {/* Solid, frosted backgrounds, so the badges read over any photo. */}
        {isMine && (
          <div data-testid="tool-card-badges" className="absolute top-2.5 left-2.5 flex gap-1.5">
            <Badge variant="secondary" className={ON_PHOTO}>
              Yours
            </Badge>
          </div>
        )}
        {availability && (
          <div data-testid="tool-card-availability" className="absolute top-2.5 right-2.5 flex">
            <AvailabilityBadge availability={availability} className={ON_PHOTO} />
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-0.5 px-0.5">
        <div className="flex items-center gap-2">
          <Link
            href={`/tools/${tool._id}`}
            className="min-w-0 flex-1 truncate rounded-sm text-sm font-medium outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50 sm:text-base"
          >
            {tool.name}
          </Link>
          {action && <div className="relative z-10 shrink-0">{action}</div>}
        </div>
        {children && <div className="mt-1.5 flex flex-1 flex-col">{children}</div>}
      </div>
    </article>
  )
}
