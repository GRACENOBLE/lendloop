import Image from 'next/image'
import { Icon } from '@/components/common/Icon'
import type { ToolCategory } from '@/convex/tools'
import { cn } from '@/lib/utils'
import { CATEGORY_ICONS } from '../labels'

interface ToolImageProps {
  src: string | null
  category: ToolCategory
  alt: string
  className?: string
  iconClassName?: string
}

/**
 * A tool's photo in a 4:3 frame, or its category icon on a muted background.
 *
 * Photos are Convex storage URLs, which come from the Convex deployment
 * (`http://127.0.0.1:3210` locally, `https://<name>.convex.cloud` in production).
 * They are rendered `unoptimized`: the browser loads them straight from Convex,
 * so the Next.js image optimizer never fetches user-uploaded files and no
 * `remotePatterns` or `dangerouslyAllowLocalIP` entry is needed.
 */
export function ToolImage({ src, category, alt, className, iconClassName }: ToolImageProps) {
  return (
    <div className={cn('relative aspect-[4/3] overflow-hidden bg-muted', className)}>
      {src ? (
        <Image src={src} alt={alt} fill unoptimized className="object-cover" />
      ) : (
        <div
          data-testid="tool-image-placeholder"
          className="flex size-full items-center justify-center text-muted-foreground/50"
        >
          <Icon icon={CATEGORY_ICONS[category]} className={cn('size-10', iconClassName)} strokeWidth={1.25} />
        </div>
      )}
    </div>
  )
}
