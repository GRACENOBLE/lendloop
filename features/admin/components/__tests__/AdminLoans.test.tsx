import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ConvexError } from 'convex/values'
import type { AdminLoan } from '@/convex/admin'
import type { Id } from '@/convex/_generated/dataModel'
import type { UserProfile } from '@/convex/users'
import { loanId, toolId } from '@/features/lending/components/__tests__/fixtures'

const mocks = vi.hoisted(() => ({
  me: vi.fn(),
  paginated: vi.fn(),
  loadMore: vi.fn(),
  setTrusted: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock('convex/react', async () => {
  const { getFunctionName } = await import('convex/server')
  type Ref = Parameters<typeof getFunctionName>[0]
  return {
    useConvexAuth: () => ({ isLoading: false, isAuthenticated: true }),
    useQuery: (ref: Ref, args: unknown) => {
      if (getFunctionName(ref) !== 'users:me') throw new Error('unexpected query')
      return args === 'skip' ? undefined : mocks.me()
    },
    usePaginatedQuery: (ref: Ref, args: unknown, options: unknown) =>
      mocks.paginated(getFunctionName(ref), args, options),
    useMutation: (ref: Ref) => {
      if (getFunctionName(ref) !== 'admin:setTrustedLender') throw new Error('unexpected mutation')
      return mocks.setTrusted
    },
  }
})
vi.mock('sonner', () => ({ toast: mocks.toast }))

import { AdminLoans } from '../AdminLoans'

const userId = (n: number) => `m57a1b2c3d4e5f6g7h8j9k0p1q2r3s4${n}` as Id<'users'>

const profile = (isAdmin: boolean): UserProfile => ({
  uid: 'user_admin',
  email: 'admin@example.com',
  displayName: 'Ada Admin',
  photoUrl: null,
  isAdmin,
  trustedLender: false,
})

const loan = (n: number, overrides: Partial<AdminLoan> = {}): AdminLoan => ({
  _id: loanId(n),
  status: 'approved',
  startDate: '2027-03-04',
  endDate: '2027-03-08',
  _creationTime: 1_800_000_000_000 + n,
  toolId: toolId(n),
  toolName: `Ladder ${n}`,
  ownerId: userId(n),
  ownerName: `Owner ${n}`,
  ownerTrusted: false,
  borrowerId: userId(9),
  borrowerName: 'Bea Borrower',
  ...overrides,
})

function page(results: AdminLoan[], status = 'Exhausted') {
  return { results, status, isLoading: status.startsWith('Loading'), loadMore: mocks.loadMore }
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.me.mockReturnValue(profile(true))
  mocks.paginated.mockReturnValue(page([]))
  mocks.setTrusted.mockResolvedValue(null)
})

const row = (text: string) => screen.getByText(text).closest('li') as HTMLElement

describe('AdminLoans', () => {
  it('shows a skeleton while the profile loads, without asking for loans', () => {
    mocks.me.mockReturnValue(undefined)
    mocks.paginated.mockReturnValue(page([], 'LoadingFirstPage'))
    render(<AdminLoans />)
    expect(screen.getByTestId('request-list-skeleton')).toBeInTheDocument()
    expect(mocks.paginated).toHaveBeenCalledWith('admin:allLoans', 'skip', { initialNumItems: 25 })
  })

  it('turns away anyone who is not an admin, without asking for loans', () => {
    mocks.me.mockReturnValue(profile(false))
    mocks.paginated.mockReturnValue(page([], 'LoadingFirstPage'))
    render(<AdminLoans />)
    expect(screen.getByText('Admins only')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to tools' })).toHaveAttribute('href', '/tools')
    expect(screen.queryByTestId('request-list-skeleton')).not.toBeInTheDocument()
    expect(mocks.paginated).toHaveBeenCalledWith('admin:allLoans', 'skip', { initialNumItems: 25 })
    expect(mocks.paginated).not.toHaveBeenCalledWith('admin:allLoans', {}, expect.anything())
  })

  it('turns away a signed-out caller too', () => {
    mocks.me.mockReturnValue(null)
    render(<AdminLoans />)
    expect(screen.getByText('Admins only')).toBeInTheDocument()
  })

  it('asks for the first 25 loans for an admin, with a skeleton until they arrive', () => {
    mocks.paginated.mockReturnValue(page([], 'LoadingFirstPage'))
    render(<AdminLoans />)
    expect(mocks.paginated).toHaveBeenCalledWith('admin:allLoans', {}, { initialNumItems: 25 })
    expect(screen.getByTestId('request-list-skeleton')).toBeInTheDocument()
  })

  it('has an empty state when there are no loans', () => {
    render(<AdminLoans />)
    expect(screen.getByText('No loans yet.')).toBeInTheDocument()
  })

  it('lists each loan with its status, tool, lender, borrower and dates', () => {
    mocks.paginated.mockReturnValue(
      page([
        loan(1, { ownerTrusted: true }),
        loan(2, { status: 'pending', toolName: null, startDate: '2027-04-01', endDate: '2027-04-01' }),
      ]),
    )
    render(<AdminLoans />)

    const [first, second] = screen.getAllByRole('listitem')
    expect(within(first).getByRole('link', { name: 'Ladder 1' })).toHaveAttribute('href', `/tools/${toolId(1)}`)
    expect(within(first).getByText('Approved')).toBeInTheDocument()
    expect(within(first).getByText('Owner 1')).toBeInTheDocument()
    expect(within(first).getByText('Trusted lender')).toBeInTheDocument()
    expect(within(first).getByText('Bea Borrower')).toBeInTheDocument()
    expect(within(first).getByText('Mar 4 – Mar 8, 2027')).toBeInTheDocument()

    expect(within(second).queryByRole('link')).not.toBeInTheDocument()
    expect(within(second).getByText('Removed listing')).toHaveClass('text-muted-foreground')
    expect(within(second).getByText('Pending')).toBeInTheDocument()
    expect(within(second).queryByText('Trusted lender')).not.toBeInTheDocument()
    expect(within(second).getByText('Apr 1, 2027')).toBeInTheDocument()
  })

  it('marks a lender trusted', async () => {
    const user = userEvent.setup()
    mocks.paginated.mockReturnValue(page([loan(1)]))
    render(<AdminLoans />)
    await user.click(within(row('Owner 1')).getByRole('button', { name: 'Mark trusted: Owner 1' }))

    expect(mocks.setTrusted).toHaveBeenCalledWith({ userId: userId(1), trusted: true })
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith('Owner 1 is now a trusted lender.'))
  })

  it('removes the mark from a trusted lender', async () => {
    const user = userEvent.setup()
    mocks.paginated.mockReturnValue(page([loan(1, { ownerTrusted: true })]))
    render(<AdminLoans />)
    await user.click(within(row('Owner 1')).getByRole('button', { name: 'Remove trusted: Owner 1' }))

    expect(mocks.setTrusted).toHaveBeenCalledWith({ userId: userId(1), trusted: false })
    await waitFor(() =>
      expect(mocks.toast.success).toHaveBeenCalledWith('Owner 1 is no longer a trusted lender.'),
    )
  })

  it('shows a toast when the change fails', async () => {
    const user = userEvent.setup()
    mocks.setTrusted.mockRejectedValue(new ConvexError({ code: 'forbidden', message: 'only an admin can do this' }))
    mocks.paginated.mockReturnValue(page([loan(1)]))
    render(<AdminLoans />)
    await user.click(screen.getByRole('button', { name: /mark trusted/i }))

    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith('Only an admin can do this'))
    expect(mocks.toast.success).not.toHaveBeenCalled()
  })

  it('loads 25 more on request while there are more', async () => {
    const user = userEvent.setup()
    mocks.paginated.mockReturnValue(page([loan(1)], 'CanLoadMore'))
    render(<AdminLoans />)
    await user.click(screen.getByRole('button', { name: 'Load more' }))
    expect(mocks.loadMore).toHaveBeenCalledWith(25)
  })

  it('disables Load more while loading, and hides it at the end', () => {
    mocks.paginated.mockReturnValue(page([loan(1)], 'LoadingMore'))
    const { rerender } = render(<AdminLoans />)
    expect(screen.getByRole('button', { name: /loading/i })).toBeDisabled()

    mocks.paginated.mockReturnValue(page([loan(1)], 'Exhausted'))
    rerender(<AdminLoans />)
    expect(screen.queryByRole('button', { name: /load more|loading/i })).not.toBeInTheDocument()
  })
})
