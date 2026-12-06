import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { LoanAutomation } from '@/convex/loans'
import { AutomationNote } from '../AutomationNote'

const NOW = new Date('2027-03-10T12:00:00Z').getTime()
const notice: LoanAutomation = {
  kind: 'request_notification',
  status: 'sent',
  at: NOW - 3 * 3_600_000,
  recipient: 'owner',
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})

afterEach(() => vi.useRealTimers())

describe('AutomationNote', () => {
  it('describes the activity from the viewer side inside a machine-readable time', () => {
    render(<AutomationNote activity={notice} viewer="borrower" />)
    const time = screen.getByText('Owner notified 3 hours ago')
    expect(time.tagName).toBe('TIME')
    expect(time).toHaveAttribute('dateTime', '2027-03-10T09:00:00.000Z')
    expect(time).toHaveAttribute('title')
  })

  it('speaks to the viewer when they were notified', () => {
    render(<AutomationNote activity={notice} viewer="owner" />)
    expect(screen.getByText('You were notified 3 hours ago')).toBeInTheDocument()
  })

  it('uses a muted tone for a sent notice and a warning tone for a failure', () => {
    const { container, rerender } = render(<AutomationNote activity={notice} viewer="owner" />)
    expect(container.firstElementChild).toHaveClass('text-muted-foreground')
    rerender(<AutomationNote activity={{ ...notice, status: 'failed' }} viewer="borrower" />)
    expect(container.firstElementChild).toHaveClass('text-destructive/80')
    expect(screen.getByText("Couldn't notify the owner 3 hours ago")).toBeInTheDocument()
  })

  it('reads the clock again when a newer activity arrives', () => {
    const { rerender } = render(<AutomationNote activity={notice} viewer="owner" />)
    vi.setSystemTime(NOW + 3 * 3_600_000)
    rerender(<AutomationNote activity={{ ...notice, at: NOW + 2 * 3_600_000 }} viewer="owner" />)
    expect(screen.getByText('You were notified 1 hour ago')).toBeInTheDocument()
  })

  it('hides its icon from screen readers', () => {
    const { container } = render(<AutomationNote activity={notice} viewer="owner" />)
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })
})
