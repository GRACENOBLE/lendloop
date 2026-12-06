'use client'

import { Bookmark01Icon } from '@hugeicons/core-free-icons'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { api } from '@/convex/_generated/api'
import { useSignedInQuery } from '../hooks/useSignedInQuery'
import { BookmarkButton } from './BookmarkButton'
import { EmptyState } from './EmptyState'
import { ToolCard } from './ToolCard'
import { ToolGrid, ToolGridSkeleton } from './ToolGrid'

/** The tools the caller bookmarked, most recent first, each with its bookmark toggle. */
export function MyBookmarks() {
  const tools = useSignedInQuery(api.bookmarks.myBookmarks, {})

  if (tools === undefined) return <ToolGridSkeleton count={4} />
  if (tools.length === 0) {
    return (
      <EmptyState
        icon={Bookmark01Icon}
        title="No bookmarks yet."
        description="Bookmark a tool from its card or its page to find it again here."
        action={
          <Button asChild>
            <Link href="/tools">Browse the board</Link>
          </Button>
        }
      />
    )
  }

  return (
    <ToolGrid>
      {tools.map((tool) => (
        <ToolCard
          key={tool._id}
          tool={tool}
          availability={tool.availability}
          isMine={tool.isMine}
          action={<BookmarkButton toolId={tool._id} toolName={tool.name} />}
        />
      ))}
    </ToolGrid>
  )
}
