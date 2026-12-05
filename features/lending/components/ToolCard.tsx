import Link from 'next/link'
import type { ReactNode } from 'react'
import { Badge } from '@/components/ui/badge'
import type { PublicTool } from '@/convex/tools'
import { CATEGORY_LABELS, type Availability } from '../labels'
import { AvailabilityBadge } from './Badges'
import { ToolImage } from './ToolImage'

interface ToolCardProps {
  tool: PublicTool
  /** Omitted on the public feed, which only lists available tools. */
  availability?: Availability
  isMine?: boolean
  /** The public feed leaves it out: the category list beside the grid covers it. */
  showCategory?: boolean
  /** A control over the photo's top-right corner, such as a BookmarkButton. */
  action?: ReactNode
  children?: ReactNode
}

/**
 * A tool in a grid: the photo in a rounded tile, with the name, category and availability
 * under it and no card around them. The whole thing links to the tool's page; `action`
 * sits beside the link rather than in it, since a button can't go inside a link.
 */
export function ToolCard({
  tool,
  availability,
  isMine = false,
  showCategory = true,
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
          {isMine && (
            <Badge variant="secondary" className="absolute top-2.5 left-2.5">
              Yours
            </Badge>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-0.5 px-0.5">
          <p className="truncate text-sm font-medium sm:text-base">{tool.name}</p>
          {showCategory && (
            <p className="text-xs text-muted-foreground sm:text-sm">{CATEGORY_LABELS[tool.category]}</p>
          )}
          {availability && <AvailabilityBadge availability={availability} className="mt-1.5" />}
          {children && <div className="mt-1.5 flex flex-1 flex-col">{children}</div>}
        </div>
      </Link>
      {action && <div className="absolute top-2.5 right-2.5">{action}</div>}
    </div>
  )
}
