import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { AdminLoan } from '@/convex/loans'
import { loanId, toolId } from '@/features/lending/components/__tests__/fixtures'

const mocks = vi.hoisted(() => ({ query: vi.fn() }))
vi.mock('convex/react', async () => {
  const { getFunctionName } = await import('convex/server')
  return {
    useConvexAuth: () => ({ isLoading: false, isAuthenticated: true }),
    useQuery: (ref: Parameters<typeof getFunctionName>[0], args: unknown) => mocks.query(getFunctionName(ref), args),
  }
})

import { AllLoans } from '../AllLoans'

const loan = (n: number, overrides: Partial<AdminLoan> = {}): AdminLoan => ({
  _id: loanId(n),
  _creationTime: n,
  status: 'pending',
  startDate: '2027-03-04',
  endDate: '2027-03-08',
  toolId: toolId(n),
  toolName: `Tool ${n}`,
  ownerName: `Owner ${n}`,
  borrowerName: `Borrower ${n}`,
  ...overrides,
})

beforeAll(() => {
  // Radix Select needs these pointer/scroll APIs, which jsdom lacks.
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.setPointerCapture ??= () => {}
  Element.prototype.releasePointerCapture ??= () => {}
  Element.prototype.scrollIntoView ??= () => {}
})

beforeEach(() => mocks.query.mockReset())

describe('AllLoans', () => {
  it('reads every loan, with a skeleton meanwhile', () => {
    mocks.query.mockReturnValue(undefined)
    render(<AllLoans />)
    expect(mocks.query).toHaveBeenCalledWith('loans:all', {})
    expect(screen.getByTestId('request-list-skeleton')).toBeInTheDocument()
  })

  it('lists each loan with its tool, borrower, owner, dates and status', () => {
    mocks.query.mockReturnValue([loan(1), loan(2, { status: 'approved', toolName: null })])
    render(<AllLoans />)
    expect(screen.getByText('2 loans')).toBeInTheDocument()
    const [first, second] = screen.getAllByRole('listitem')
    expect(within(first).getByRole('link', { name: 'Tool 1' })).toHaveAttribute('href', `/tools/${toolId(1)}`)
    expect(first).toHaveTextContent('Borrower 1 borrowing from Owner 1')
    expect(within(first).getByText('Mar 4 – Mar 8, 2027')).toBeInTheDocument()
    expect(within(first).getByText('Pending')).toBeInTheDocument()
    expect(within(second).getByText('Removed tool')).toBeInTheDocument()
    expect(within(second).queryByRole('link')).not.toBeInTheDocument()
    expect(within(second).getByText('Approved')).toBeInTheDocument()
  })

  it('filters by status', async () => {
    const user = userEvent.setup()
    mocks.query.mockReturnValue([])
    render(<AllLoans />)
    expect(screen.getByText('No loans yet.')).toBeInTheDocument()
    await user.click(screen.getByRole('combobox', { name: /filter by status/i }))
    await user.click(await screen.findByRole('option', { name: 'Returned' }))
    expect(mocks.query).toHaveBeenLastCalledWith('loans:all', { status: 'returned' })
    expect(screen.getByText('No returned loans.')).toBeInTheDocument()
  })
})
