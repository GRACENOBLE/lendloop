import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ConvexError } from 'convex/values'
import { loanId, myRequest } from './fixtures'

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  cancel: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock('convex/react', async () => {
  const { getFunctionName } = await import('convex/server')
  return {
    useConvexAuth: () => ({ isLoading: false, isAuthenticated: true }),
    useQuery: (ref: Parameters<typeof getFunctionName>[0], args: unknown) =>
      mocks.query(getFunctionName(ref), args),
    useMutation: (ref: Parameters<typeof getFunctionName>[0]) => {
      if (getFunctionName(ref) !== 'loans:cancel') throw new Error('unexpected mutation')
      return mocks.cancel
    },
  }
})
vi.mock('sonner', () => ({ toast: mocks.toast }))

import { MyRequests } from '../MyRequests'

beforeEach(() => {
  vi.clearAllMocks()
  mocks.query.mockReset()
  mocks.cancel.mockResolvedValue(null)
})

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

  it('lets the borrower withdraw a pending request, and only a pending one', async () => {
    const user = userEvent.setup()
    mocks.query.mockReturnValue([myRequest, { ...myRequest, _id: loanId(2), status: 'approved', toolName: 'Ladder' }])
    render(<MyRequests />)
    const [pending, approved] = screen.getAllByRole('listitem')
    expect(within(approved).queryByRole('button', { name: /withdraw/i })).not.toBeInTheDocument()

    await user.click(within(pending).getByRole('button', { name: /withdraw/i }))
    expect(mocks.cancel).toHaveBeenCalledWith({ loanId: myRequest._id })
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith('Withdrew your request for Cordless drill.'))
  })

  it('shows the server’s reason when withdrawing fails', async () => {
    const user = userEvent.setup()
    mocks.cancel.mockRejectedValue(new ConvexError({ code: 'conflict', message: 'request is approved, not pending' }))
    mocks.query.mockReturnValue([myRequest])
    render(<MyRequests />)
    await user.click(screen.getByRole('button', { name: /withdraw/i }))
    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith('Request is approved, not pending'))
  })
})
