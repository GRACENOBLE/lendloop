import { SearchRemoveIcon } from '@hugeicons/core-free-icons'
import { Icon } from '@/components/common/Icon'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'

interface ToolNotFoundProps {
  title?: string
  description?: string
  children?: ReactNode
}

export function ToolNotFound({
  title = 'Tool not found',
  description = 'It may have been removed, or the link is mistyped.',
  children,
}: ToolNotFoundProps) {
  return (
    <div className="flex flex-col items-center px-6 py-20 text-center">
      <div className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Icon icon={SearchRemoveIcon} className="size-5" />
      </div>
      <h1 className="mt-4 text-xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
      <div className="mt-6 flex gap-3">
        {children}
        <Button asChild variant={children ? 'outline' : 'default'}>
          <Link href="/tools">Back to the board</Link>
        </Button>
      </div>
    </div>
  )
}
