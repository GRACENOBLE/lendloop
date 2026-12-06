'use client'

import { Alert02Icon, Notification03Icon } from '@hugeicons/core-free-icons'
import { useState } from 'react'
import { Icon } from '@/components/common/Icon'
import type { LoanAutomation } from '@/convex/loans'
import { cn } from '@/lib/utils'
import { describeAutomation } from '../automation'

const fullDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

/**
 * The newest thing an n8n automation did for a loan ("Owner notified 3 hours ago"), as a
 * small line under a request. The relative time is fixed when the row first renders.
 */
export function AutomationNote({
  activity,
  viewer,
}: {
  activity: LoanAutomation
  viewer: LoanAutomation['recipient']
}) {
  // Read the clock once, outside render's pure path; the label doesn't tick.
  const [now] = useState(() => Date.now())
  const failed = activity.status === 'failed'
  return (
    <p className={cn('flex items-center gap-1 text-xs', failed ? 'text-destructive/80' : 'text-muted-foreground')}>
      <Icon icon={failed ? Alert02Icon : Notification03Icon} className="size-3.5 shrink-0" />
      <time dateTime={new Date(activity.at).toISOString()} title={fullDate.format(activity.at)}>
        {describeAutomation(activity, viewer, now)}
      </time>
    </p>
  )
}
