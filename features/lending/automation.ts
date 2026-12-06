import type { LoanAutomation } from '@/convex/loans'

const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS

const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })

/** "just now", "5 minutes ago", "yesterday", "last month"… A time in the future reads "just now". */
export function timeAgo(at: number, now: number): string {
  const ago = now - at
  if (ago < MINUTE_MS) return 'just now'
  if (ago < HOUR_MS) return relative.format(-Math.floor(ago / MINUTE_MS), 'minute')
  if (ago < DAY_MS) return relative.format(-Math.floor(ago / HOUR_MS), 'hour')
  const days = Math.floor(ago / DAY_MS)
  if (days < 30) return relative.format(-days, 'day')
  if (days < 365) return relative.format(-Math.floor(days / 30), 'month')
  return relative.format(-Math.floor(days / 365), 'year')
}

const SIDE_LABELS = { owner: 'Owner', borrower: 'Borrower' } as const

/**
 * One line about the newest thing n8n did for a loan, from the viewer's side: "Reminder
 * sent 2 days ago", "Owner notified just now", "You were notified 3 hours ago",
 * "Couldn't notify the borrower 5 minutes ago".
 */
export function describeAutomation(
  { kind, status, at, recipient }: LoanAutomation,
  viewer: LoanAutomation['recipient'],
  now: number,
): string {
  const ago = timeAgo(at, now)
  if (kind === 'overdue_reminder') {
    return status === 'sent' ? `Reminder sent ${ago}` : `Reminder couldn't be sent ${ago}`
  }
  const isViewer = recipient === viewer
  if (status === 'sent') return isViewer ? `You were notified ${ago}` : `${SIDE_LABELS[recipient]} notified ${ago}`
  return `Couldn't notify ${isViewer ? 'you' : `the ${recipient}`} ${ago}`
}
