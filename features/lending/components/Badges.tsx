import { CheckmarkBadge01Icon } from '@hugeicons/core-free-icons'
import { Icon } from '@/components/common/Icon'
import { Badge } from '@/components/ui/badge'
import type { LoanStatus } from '@/convex/loans'
import { cn } from '@/lib/utils'
import { AVAILABILITY_LABELS, LOAN_STATUS_LABELS, type Availability } from '../labels'

export function AvailabilityBadge({ availability, className }: { availability: Availability; className?: string }) {
  const available = availability === 'available'
  return (
    // Text a touch smaller than the badge's text-xs, with no extra line height, so it
    // centers in the 20px pill. The dot is 0.375rem rounded to whole pixels: Chrome snaps
    // a box's edges to pixels, so a fractional size (~7.4px on a scaled-up wide screen)
    // could paint 8 wide by 7 tall, an oval. It doesn't shrink either. It is green (the
    // theme's success color) when the tool is available, grey when it's on loan.
    <Badge
      variant={available ? 'outline' : 'secondary'}
      className={cn('gap-1.5 text-[0.6875rem] leading-none', className)}
    >
      <span
        aria-hidden
        className={cn('size-[round(0.375rem,1px)] shrink-0 rounded-full', available ? 'bg-success' : 'bg-muted-foreground/50')}
      />
      {AVAILABILITY_LABELS[availability]}
    </Badge>
  )
}

const STATUS_VARIANTS = {
  pending: 'outline',
  approved: 'default',
  declined: 'destructive',
  returned: 'secondary',
} as const satisfies Record<LoanStatus, 'outline' | 'default' | 'destructive' | 'secondary'>

export function LoanStatusBadge({ status }: { status: LoanStatus }) {
  return <Badge variant={STATUS_VARIANTS[status]}>{LOAN_STATUS_LABELS[status]}</Badge>
}

/** A lender an admin vouched for (`users.setTrustedLender`). */
export function TrustedLenderBadge({ className }: { className?: string }) {
  return (
    <Badge variant="outline" className={cn('gap-1 text-[0.6875rem] leading-none', className)}>
      <Icon icon={CheckmarkBadge01Icon} className="text-success" />
      Trusted Lender
    </Badge>
  )
}
