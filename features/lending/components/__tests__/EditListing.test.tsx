import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { drillDetail } from './fixtures'

const mocks = vi.hoisted(() => ({ query: vi.fn() }))
vi.mock('convex/react', async () => {
  const { getFunctionName } = await import('convex/server')
  return {
    useConvexAuth: () => ({ isLoading: false, isAuthenticated: true }),
    useQuery: (ref: Parameters<typeof getFunctionName>[0], args: unknown) => mocks.query(getFunctionName(ref), args),
  }
})
vi.mock('../ListingForm', () => ({
  ListingForm: ({ tool }: { tool: { name: string } }) => <form aria-label={`Edit ${tool.name}`} />,
}))

import { EditListing } from '../EditListing'

beforeEach(() => mocks.query.mockReset())

describe('EditListing', () => {
  it('reads the tool, showing a skeleton meanwhile', () => {
    mocks.query.mockReturnValue(undefined)
    render(<EditListing toolId={drillDetail._id} />)
    expect(mocks.query).toHaveBeenCalledWith('tools:get', { toolId: drillDetail._id })
    expect(screen.getByTestId('edit-listing-skeleton')).toBeInTheDocument()
  })

  it('says so when the tool is gone', () => {
    mocks.query.mockReturnValue(null)
    render(<EditListing toolId={drillDetail._id} />)
    expect(screen.getByRole('heading', { name: /tool not found/i })).toBeInTheDocument()
  })

  it('refuses someone else’s listing, admins included, with a way back to it', () => {
    mocks.query.mockReturnValue({ ...drillDetail, isMine: false, canRemove: true })
    render(<EditListing toolId={drillDetail._id} />)
    expect(screen.getByRole('heading', { name: /only its owner can edit this listing/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /back to the tool/i })).toHaveAttribute('href', `/tools/${drillDetail._id}`)
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
  })

  it('shows the form for the owner', () => {
    mocks.query.mockReturnValue({ ...drillDetail, isMine: true })
    render(<EditListing toolId={drillDetail._id} />)
    expect(screen.getByRole('form', { name: 'Edit Cordless drill' })).toBeInTheDocument()
  })
})
