import { CheckmarkBadge01Icon } from '@hugeicons/core-free-icons'
import { Icon } from '@/components/common/Icon'
import { Badge } from '@/components/ui/badge'
import type { LoanStatus } from '@/convex/loans'
import { cn } from '@/lib/utils'
import { AVAILABILITY_LABELS, LOAN_STATUS_LABELS, type Availability } from '../labels'

/**
 * Green (the theme's success color) when the tool is available, grey when it's on loan.
 * 0.375rem rounded to whole pixels: Chrome snaps a box's edges to pixels, so a fractional
 * size (~7.4px on a scaled-up wide screen) could paint 8 wide by 7 tall, an oval. It doesn't
 * shrink either.
 */
function AvailabilityDot({ availability }: { availability: Availability }) {
  return (
    <span
      aria-hidden
      className={cn(
        'size-[round(0.375rem,1px)] shrink-0 rounded-full',
        availability === 'available' ? 'bg-success' : 'bg-muted-foreground/50',
      )}
    />
  )
}

export function AvailabilityBadge({ availability, className }: { availability: Availability; className?: string }) {
  return (
    // Text a touch smaller than the badge's text-xs, with no extra line height, so it
    // centers in the 20px pill.
    <Badge
      variant={availability === 'available' ? 'outline' : 'secondary'}
      className={cn('gap-1.5 text-[0.6875rem] leading-none', className)}
    >
      <AvailabilityDot availability={availability} />
      {AVAILABILITY_LABELS[availability]}
    </Badge>
  )
}

/** Availability as plain text after its dot, with no pill: for a list of properties. */
export function AvailabilityLabel({ availability, className }: { availability: Availability; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5', className)}>
      <AvailabilityDot availability={availability} />
      {AVAILABILITY_LABELS[availability]}
    </span>
  )
}

const STATUS_VARIANTS = {
  pending: 'outline',
  approved: 'default',
  declined: 'destructive',
  returned: 'secondary',
} as const satisfies Record<LoanStatus, 'outline' | 'default' | 'destructive' | 'secondary'>

/**
 * The request rows are muted panels (RequestList), where an outline pill would be the only
 * outline and a secondary one the same grey as the row: pending and returned are white
 * pills instead, returned with muted text since that loan is over.
 */
const STATUS_CLASSES: Partial<Record<LoanStatus, string>> = {
  pending: 'border-transparent bg-background text-foreground',
  returned: 'border-transparent bg-background text-muted-foreground',
}

export function LoanStatusBadge({ status }: { status: LoanStatus }) {
  return (
    <Badge variant={STATUS_VARIANTS[status]} className={STATUS_CLASSES[status]}>
      {LOAN_STATUS_LABELS[status]}
    </Badge>
  )
}

/** An admin vouched for this lender (`ownerTrusted`); shown beside their name. */
export function TrustedLenderBadge({ className }: { className?: string }) {
  return (
    <Badge variant="secondary" className={cn('gap-1', className)}>
      <Icon icon={CheckmarkBadge01Icon} />
      Trusted lender
    </Badge>
  )
}
