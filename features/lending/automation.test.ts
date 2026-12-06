import { describe, expect, it } from 'vitest'
import type { LoanAutomation } from '@/convex/loans'
import { describeAutomation, timeAgo } from './automation'

const NOW = new Date('2027-03-10T12:00:00Z').getTime()
const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

describe('timeAgo', () => {
  it.each([
    [0, 'just now'],
    [59_000, 'just now'],
    [MINUTE, '1 minute ago'],
    [5 * MINUTE, '5 minutes ago'],
    [3 * HOUR, '3 hours ago'],
    [DAY, 'yesterday'],
    [2 * DAY, '2 days ago'],
    [45 * DAY, 'last month'],
    [400 * DAY, 'last year'],
  ])('describes %i ms ago as "%s"', (ago, expected) => {
    expect(timeAgo(NOW - ago, NOW)).toBe(expected)
  })

  it('treats a time slightly in the future (clock skew) as just now', () => {
    expect(timeAgo(NOW + 5_000, NOW)).toBe('just now')
  })
})

describe('describeAutomation', () => {
  const at = NOW - 2 * DAY
  const reminder: LoanAutomation = { kind: 'overdue_reminder', status: 'sent', at, recipient: 'borrower' }
  const notice: LoanAutomation = { kind: 'request_notification', status: 'sent', at, recipient: 'owner' }

  it('describes a sent reminder the same way to both sides', () => {
    expect(describeAutomation(reminder, 'owner', NOW)).toBe('Reminder sent 2 days ago')
    expect(describeAutomation(reminder, 'borrower', NOW)).toBe('Reminder sent 2 days ago')
  })

  it('describes a failed reminder', () => {
    expect(describeAutomation({ ...reminder, status: 'failed' }, 'owner', NOW)).toBe(
      "Reminder couldn't be sent 2 days ago",
    )
  })

  it('names the other side when they were notified', () => {
    expect(describeAutomation(notice, 'borrower', NOW)).toBe('Owner notified 2 days ago')
    expect(describeAutomation({ ...notice, recipient: 'borrower' }, 'owner', NOW)).toBe(
      'Borrower notified 2 days ago',
    )
  })

  it('speaks to the viewer when they were the one notified', () => {
    expect(describeAutomation(notice, 'owner', NOW)).toBe('You were notified 2 days ago')
  })

  it('describes a failed notification', () => {
    expect(describeAutomation({ ...notice, status: 'failed' }, 'borrower', NOW)).toBe(
      "Couldn't notify the owner 2 days ago",
    )
    expect(describeAutomation({ ...notice, status: 'failed' }, 'owner', NOW)).toBe("Couldn't notify you 2 days ago")
  })

  it('uses "just now" for fresh activity', () => {
    expect(describeAutomation({ ...reminder, at: NOW }, 'owner', NOW)).toBe('Reminder sent just now')
  })
})
