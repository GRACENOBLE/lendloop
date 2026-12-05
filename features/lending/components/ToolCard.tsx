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
  children?: ReactNode
}

/** A tool in a grid; the whole card links to the tool's page. */
export function ToolCard({ tool, availability, isMine = false, children }: ToolCardProps) {
  return (
    <Link
      href={`/tools/${tool._id}`}
      className="group flex flex-col overflow-hidden rounded-xl border bg-card text-card-foreground transition-shadow outline-none hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <div className="relative">
        <ToolImage
          src={tool.imageUrl}
          category={tool.category}
          alt={tool.name}
          className="transition-transform duration-300 group-hover:scale-[1.02]"
        />
        {isMine && (
          <Badge variant="secondary" className="absolute top-3 left-3 shadow-sm">
            Yours
          </Badge>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-3 sm:p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <p className="truncate font-medium">{tool.name}</p>
            <p className="text-sm text-muted-foreground">{CATEGORY_LABELS[tool.category]}</p>
          </div>
          {availability && <AvailabilityBadge availability={availability} className="mt-0.5" />}
        </div>
        {children}
      </div>
    </Link>
  )
}
