import { cn } from '@/lib/utils'
import { LogoMark } from './Logo'

/**
 * The logo mark, turning: what shows while a page is on its way (app/(dashboard)/loading.tsx).
 * A loading status for assistive tech, named by `label`; the mark itself is decorative. With
 * reduced motion it holds still and pulses instead.
 */
export function PageLoader({ label = 'Loading', className }: { label?: string; className?: string }) {
  return (
    <div role="status" aria-label={label} className={cn('flex items-center justify-center', className)}>
      <LogoMark className="h-10 animate-spin [animation-duration:1.4s] motion-reduce:animate-pulse" />
    </div>
  )
}
