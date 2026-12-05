import { Badge } from '@/components/ui/badge'
import type { LoanStatus } from '@/convex/loans'
import { cn } from '@/lib/utils'
import { AVAILABILITY_LABELS, LOAN_STATUS_LABELS, type Availability } from '../labels'

export function AvailabilityBadge({ availability, className }: { availability: Availability; className?: string }) {
  const available = availability === 'available'
  return (
    <Badge variant={available ? 'outline' : 'secondary'} className={cn('gap-1.5', className)}>
      <span
        aria-hidden
        className={cn('size-1.5 rounded-full', available ? 'bg-primary' : 'bg-muted-foreground/50')}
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
