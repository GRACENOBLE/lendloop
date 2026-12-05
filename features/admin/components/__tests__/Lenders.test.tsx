import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ConvexError } from 'convex/values'
import type { Id } from '@/convex/_generated/dataModel'
import type { Lender } from '@/convex/users'

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  setTrusted: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock('convex/react', async () => {
  const { getFunctionName } = await import('convex/server')
  return {
    useConvexAuth: () => ({ isLoading: false, isAuthenticated: true }),
    useQuery: (ref: Parameters<typeof getFunctionName>[0], args: unknown) => mocks.query(getFunctionName(ref), args),
    useMutation: (ref: Parameters<typeof getFunctionName>[0]) => {
      if (getFunctionName(ref) !== 'users:setTrustedLender') throw new Error('unexpected mutation')
      return mocks.setTrusted
    },
  }
})
vi.mock('sonner', () => ({ toast: mocks.toast }))

import { Lenders } from '../Lenders'

const lender = (n: number, overrides: Partial<Lender> = {}): Lender => ({
  _id: `jh7f3c2kx0b9q8w1m6v5n4p3r2s1t0a${n}` as Id<'users'>,
  name: `Lender ${n}`,
  email: `lender${n}@example.com`,
  photoUrl: null,
  listingCount: n,
  trustedLender: false,
  ...overrides,
})

beforeEach(() => {
  vi.clearAllMocks()
  mocks.query.mockReset()
  mocks.setTrusted.mockResolvedValue(null)
})

describe('Lenders', () => {
  it('reads the lenders, with a skeleton meanwhile', () => {
    mocks.query.mockReturnValue(undefined)
    render(<Lenders />)
    expect(mocks.query).toHaveBeenCalledWith('users:lenders', {})
    expect(screen.getByTestId('request-list-skeleton')).toBeInTheDocument()
  })

  it('says when there are none', () => {
    mocks.query.mockReturnValue([])
    render(<Lenders />)
    expect(screen.getByText('No lenders yet.')).toBeInTheDocument()
  })

  it('lists each lender with email, listing count and whether they are trusted', () => {
    mocks.query.mockReturnValue([lender(2, { trustedLender: true }), lender(1)])
    render(<Lenders />)
    const [trusted, plain] = screen.getAllByRole('listitem')
    expect(trusted).toHaveTextContent('lender2@example.com')
    expect(trusted).toHaveTextContent('2 listings')
    expect(within(trusted).getByText('Trusted Lender')).toBeInTheDocument()
    expect(within(trusted).getByRole('switch', { name: 'Trusted Lender: Lender 2' })).toBeChecked()
    expect(plain).toHaveTextContent('1 listing')
    expect(within(plain).queryByText('Trusted Lender')).not.toBeInTheDocument()
    expect(within(plain).getByRole('switch', { name: 'Trusted Lender: Lender 1' })).not.toBeChecked()
  })

  it('marks and unmarks a trusted lender', async () => {
    const user = userEvent.setup()
    mocks.query.mockReturnValue([lender(1), lender(2, { trustedLender: true })])
    render(<Lenders />)
    await user.click(screen.getByRole('switch', { name: 'Trusted Lender: Lender 1' }))
    expect(mocks.setTrusted).toHaveBeenCalledWith({ userId: lender(1)._id, trusted: true })
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith('Lender 1 is a Trusted Lender.'))
    await user.click(screen.getByRole('switch', { name: 'Trusted Lender: Lender 2' }))
    expect(mocks.setTrusted).toHaveBeenLastCalledWith({ userId: lender(2)._id, trusted: false })
  })

  it('shows the server’s reason when it fails', async () => {
    const user = userEvent.setup()
    mocks.setTrusted.mockRejectedValue(new ConvexError({ code: 'forbidden', message: 'only an admin can do this' }))
    mocks.query.mockReturnValue([lender(1)])
    render(<Lenders />)
    await user.click(screen.getByRole('switch'))
    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith('Only an admin can do this'))
  })
})
