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
  /** A control over the photo's top-right corner, such as a BookmarkButton. */
  action?: ReactNode
  children?: ReactNode
}

/**
 * A tool in a grid: the photo in a rounded tile with the name under it, and no card around
 * them. Availability (and "Yours" on my own tools) sits over the photo's top-left corner,
 * `action` over its top-right. The whole thing links to the tool's page; `action`
 * sits beside the link rather than in it, since a button can't go inside a link.
 */
export function ToolCard({
  tool,
  availability,
  isMine = false,
  action,
  children,
}: ToolCardProps) {
  return (
    <div className="relative flex flex-col">
      <Link
        href={`/tools/${tool._id}`}
        className="group flex flex-1 flex-col gap-2.5 rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <div className="relative overflow-hidden rounded-xl bg-muted">
          <ToolImage
            src={tool.imageUrl}
            category={tool.category}
            alt={tool.name}
            className="aspect-square transition-transform duration-300 group-hover:scale-[1.03]"
          />
          {(availability || isMine) && (
            <div data-testid="tool-card-badges" className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
              {/* Solid, frosted backgrounds, so the badges read over any photo. */}
              {availability && <AvailabilityBadge availability={availability} className={ON_PHOTO} />}
              {isMine && (
                <Badge variant="secondary" className={ON_PHOTO}>
                  Yours
                </Badge>
              )}
            </div>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-0.5 px-0.5">
          <p className="truncate text-sm font-medium sm:text-base">{tool.name}</p>
          {children && <div className="mt-1.5 flex flex-1 flex-col">{children}</div>}
        </div>
      </Link>
      {action && <div className="absolute top-2.5 right-2.5">{action}</div>}
    </div>
  )
}
