import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { drillSummary, myListing } from './fixtures'

const mocks = vi.hoisted(() => ({ query: vi.fn() }))
vi.mock('convex/react', async () => {
  const { getFunctionName } = await import('convex/server')
  return {
    useConvexAuth: () => ({ isLoading: false, isAuthenticated: true }),
    useQuery: (ref: Parameters<typeof getFunctionName>[0], args: unknown) =>
      mocks.query(getFunctionName(ref), args),
  }
})

import { MyListings } from '../MyListings'

beforeEach(() => mocks.query.mockReset())

describe('MyListings', () => {
  it('shows skeletons while my listings load', () => {
    mocks.query.mockReturnValue(undefined)
    render(<MyListings />)
    expect(mocks.query).toHaveBeenCalledWith('tools:myListings', {})
    expect(screen.getByTestId('tool-grid-skeleton')).toBeInTheDocument()
  })

  it('shows an empty state that invites a first listing', () => {
    mocks.query.mockReturnValue([])
    render(<MyListings />)
    expect(screen.getByText(/you haven.t listed anything yet/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /list your first tool/i })).toHaveAttribute('href', '/listings/new')
  })

  it('shows each listing with its pending request count', () => {
    mocks.query.mockReturnValue([myListing, { ...drillSummary, isMine: true, pendingRequestCount: 0 }])
    render(<MyListings />)

    const rake = screen.getByRole('link', { name: /leaf rake/i })
    expect(rake).toHaveAttribute('href', `/tools/${myListing._id}`)
    expect(within(rake.closest('article')!).getByText('2 requests waiting')).toBeInTheDocument()
    expect(within(rake.closest('article')!).getByText('Available')).toBeInTheDocument()

    const drill = screen.getByRole('link', { name: /cordless drill/i })
    expect(within(drill.closest('article')!).queryByText(/waiting/)).not.toBeInTheDocument()
  })

  it('uses the singular for one request', () => {
    mocks.query.mockReturnValue([{ ...myListing, pendingRequestCount: 1 }])
    render(<MyListings />)
    expect(screen.getByText('1 request waiting')).toBeInTheDocument()
  })
})
