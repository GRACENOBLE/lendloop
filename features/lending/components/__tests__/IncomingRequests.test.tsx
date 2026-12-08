import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ConvexError } from 'convex/values'
import { incoming } from './fixtures'

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  mutations: {
    'loans:approve': vi.fn(),
    'loans:decline': vi.fn(),
    'loans:markReturned': vi.fn(),
  } as Record<string, ReturnType<typeof vi.fn>>,
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock('convex/react', async () => {
  const { getFunctionName } = await import('convex/server')
  return {
    useConvexAuth: () => ({ isLoading: false, isAuthenticated: true }),
    useQuery: (ref: Parameters<typeof getFunctionName>[0], args: unknown) =>
      mocks.query(getFunctionName(ref), args),
    useMutation: (ref: Parameters<typeof getFunctionName>[0]) => mocks.mutations[getFunctionName(ref)],
  }
})
vi.mock('sonner', () => ({ toast: mocks.toast }))

const posthog = vi.hoisted(() => ({ capture: vi.fn() }))
vi.mock('posthog-js', () => ({ default: posthog }))

import { IncomingRequests } from '../IncomingRequests'

const pending = incoming('pending', 1)
const approved = incoming('approved', 2)
const declined = incoming('declined', 3)
const returned = incoming('returned', 4)

beforeEach(() => {
  vi.clearAllMocks()
  mocks.query.mockReset()
  for (const fn of Object.values(mocks.mutations)) fn.mockResolvedValue(null)
})

const row = (name: string) => screen.getByText(name).closest('li') as HTMLElement

describe('IncomingRequests', () => {
  it('shows skeletons while loading and an empty state', () => {
    mocks.query.mockReturnValue(undefined)
    const { rerender } = render(<IncomingRequests />)
    expect(mocks.query).toHaveBeenCalledWith('loans:incoming', {})
    expect(screen.getByTestId('request-list-skeleton')).toBeInTheDocument()

    mocks.query.mockReturnValue([])
    rerender(<IncomingRequests />)
    expect(screen.getByText(/no requests yet/i)).toBeInTheDocument()
  })

  it('fills the space below the top bar with the empty state (flex-1 in the page\'s flex column)', () => {
    mocks.query.mockReturnValue([])
    render(<IncomingRequests />)
    expect(screen.getByText(/no requests yet/i).closest('.border-dashed')).toHaveClass('flex-1')
  })

  it('offers the right actions for each status', () => {
    mocks.query.mockReturnValue([pending, approved, declined, returned])
    render(<IncomingRequests />)

    const p = row('Leaf rake 1')
    expect(within(p).getByText('Borrower 1')).toBeInTheDocument()
    expect(within(p).getByText('Mar 4 – Mar 8, 2027')).toBeInTheDocument()
    expect(within(p).getByRole('button', { name: /approve/i })).toBeInTheDocument()
    expect(within(p).getByRole('button', { name: /decline/i })).toBeInTheDocument()
    expect(within(p).queryByRole('button', { name: /mark returned/i })).not.toBeInTheDocument()

    const a = row('Leaf rake 2')
    expect(within(a).getByRole('button', { name: /mark returned/i })).toBeInTheDocument()
    expect(within(a).queryByRole('button', { name: /approve/i })).not.toBeInTheDocument()

    for (const done of ['Leaf rake 3', 'Leaf rake 4']) {
      expect(within(row(done)).queryByRole('button')).not.toBeInTheDocument()
    }
    expect(within(row('Leaf rake 3')).getByText('Declined')).toBeInTheDocument()
    expect(within(row('Leaf rake 4')).getByText('Returned')).toBeInTheDocument()
  })

  it.each([
    ['approve', 'loans:approve', pending],
    ['decline', 'loans:decline', pending],
    ['mark returned', 'loans:markReturned', approved],
  ] as const)('%s calls %s with the loan id', async (label, fn, loan) => {
    const user = userEvent.setup()
    mocks.query.mockReturnValue([loan])
    render(<IncomingRequests />)
    await user.click(screen.getByRole('button', { name: new RegExp(label, 'i') }))
    expect(mocks.mutations[fn]).toHaveBeenCalledWith({ loanId: loan._id })
    for (const [other, mock] of Object.entries(mocks.mutations)) {
      if (other !== fn) expect(mock).not.toHaveBeenCalled()
    }
  })

  it('disables the row while the mutation runs', async () => {
    const user = userEvent.setup()
    let finish!: () => void
    mocks.mutations['loans:approve'].mockReturnValue(new Promise<null>((resolve) => (finish = () => resolve(null))))
    mocks.query.mockReturnValue([pending])
    render(<IncomingRequests />)

    await user.click(screen.getByRole('button', { name: /approve/i }))
    expect(screen.getByRole('button', { name: /approve/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: /decline/i })).toBeDisabled()

    finish()
    await waitFor(() => expect(screen.getByRole('button', { name: /approve/i })).toBeEnabled())
  })

  it('shows a toast when the mutation fails', async () => {
    const user = userEvent.setup()
    mocks.mutations['loans:approve'].mockRejectedValue(
      new ConvexError({ code: 'conflict', message: 'this tool is already on loan' }),
    )
    mocks.query.mockReturnValue([pending])
    render(<IncomingRequests />)
    await user.click(screen.getByRole('button', { name: /approve/i }))
    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith('This tool is already on loan'))
    expect(screen.getByRole('button', { name: /approve/i })).toBeEnabled()
    expect(posthog.capture).not.toHaveBeenCalled()
  })

  it.each([
    ['Approve', 'approved', pending],
    ['Decline', 'declined', pending],
    ['Mark returned', 'returned', approved],
  ] as const)('records %s in analytics once it succeeds', async (action, status, request) => {
    const user = userEvent.setup()
    mocks.query.mockReturnValue([request])
    render(<IncomingRequests />)
    await user.click(screen.getByRole('button', { name: action }))
    await waitFor(() => expect(posthog.capture).toHaveBeenCalledWith('loan_request_updated', { status }))
  })

  it('shows the latest automation activity from the owner\'s point of view', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-03-10T12:00:00Z'))
    try {
      mocks.query.mockReturnValue([
        {
          ...pending,
          lastAutomation: {
            kind: 'request_notification',
            status: 'sent',
            at: new Date('2027-03-10T09:00:00Z').getTime(),
            recipient: 'owner',
          },
        },
        {
          ...approved,
          lastAutomation: {
            kind: 'request_notification',
            status: 'failed',
            at: new Date('2027-03-10T11:55:00Z').getTime(),
            recipient: 'borrower',
          },
        },
        declined,
      ])
      render(<IncomingRequests />)
      expect(within(row(pending.toolName)).getByText('You were notified 3 hours ago')).toBeInTheDocument()
      expect(within(row(approved.toolName)).getByText("Couldn't notify the borrower 5 minutes ago")).toBeInTheDocument()
      expect(within(row(declined.toolName)).queryByText(/notif|reminder/i)).not.toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })
})
