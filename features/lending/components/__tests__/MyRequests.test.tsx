import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { loanId, myRequest } from './fixtures'

const mocks = vi.hoisted(() => ({ query: vi.fn() }))
vi.mock('convex/react', async () => {
  const { getFunctionName } = await import('convex/server')
  return {
    useConvexAuth: () => ({ isLoading: false, isAuthenticated: true }),
    useQuery: (ref: Parameters<typeof getFunctionName>[0], args: unknown) =>
      mocks.query(getFunctionName(ref), args),
  }
})

import { MyRequests } from '../MyRequests'

beforeEach(() => mocks.query.mockReset())

describe('MyRequests', () => {
  it('shows skeletons while loading', () => {
    mocks.query.mockReturnValue(undefined)
    render(<MyRequests />)
    expect(mocks.query).toHaveBeenCalledWith('loans:myRequests', {})
    expect(screen.getByTestId('request-list-skeleton')).toBeInTheDocument()
  })

  it('shows an empty state pointing to the board', () => {
    mocks.query.mockReturnValue([])
    render(<MyRequests />)
    expect(screen.getByText(/you haven.t asked to borrow anything yet/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /browse the board/i })).toHaveAttribute('href', '/tools')
  })

  it('lists requests with status, dates and owner', () => {
    mocks.query.mockReturnValue([
      myRequest,
      { ...myRequest, _id: loanId(2), status: 'approved', toolName: 'Ladder', startDate: '2027-04-01', endDate: '2027-04-01' },
    ])
    render(<MyRequests />)

    const rows = screen.getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(within(rows[0]).getByRole('link', { name: 'Cordless drill' })).toHaveAttribute(
      'href',
      `/tools/${myRequest.toolId}`,
    )
    expect(within(rows[0]).getByText('Pending')).toBeInTheDocument()
    expect(within(rows[0]).getByText('Mar 4 – Mar 8, 2027')).toBeInTheDocument()
    expect(within(rows[0]).getByText(/from alice neighbor/i)).toBeInTheDocument()

    expect(within(rows[1]).getByText('Approved')).toBeInTheDocument()
    expect(within(rows[1]).getByText('Apr 1, 2027')).toBeInTheDocument()
  })

  it("marks a trusted lender's requests", () => {
    mocks.query.mockReturnValue([
      { ...myRequest, ownerTrusted: true },
      { ...myRequest, _id: loanId(2), toolName: 'Ladder', ownerName: 'Bob Neighbor' },
    ])
    render(<MyRequests />)
    const rows = screen.getAllByRole('listitem')
    expect(within(rows[0]).getByText('Trusted lender')).toBeInTheDocument()
    expect(within(rows[1]).queryByText('Trusted lender')).not.toBeInTheDocument()
  })

  it('shows the latest automation activity on a request, and nothing when there is none', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-03-10T12:00:00Z'))
    try {
      mocks.query.mockReturnValue([
        {
          ...myRequest,
          status: 'approved',
          lastAutomation: {
            kind: 'overdue_reminder',
            status: 'sent',
            at: new Date('2027-03-08T12:00:00Z').getTime(),
            recipient: 'borrower',
          },
        },
        { ...myRequest, _id: loanId(2), toolName: 'Ladder' },
      ])
      render(<MyRequests />)
      const rows = screen.getAllByRole('listitem')
      const note = within(rows[0]).getByText('Reminder sent 2 days ago')
      expect(note.closest('time') ?? note.querySelector('time')).toHaveAttribute('dateTime', '2027-03-08T12:00:00.000Z')
      expect(within(rows[1]).queryByText(/reminder|notified|notify/i)).not.toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })
})
