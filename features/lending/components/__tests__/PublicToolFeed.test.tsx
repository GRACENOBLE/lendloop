import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { drill, rake } from './fixtures'

const mocks = vi.hoisted(() => ({ query: vi.fn() }))
vi.mock('convex/react', async () => {
  const { getFunctionName } = await import('convex/server')
  return {
    useQuery: (ref: Parameters<typeof getFunctionName>[0], args: unknown) =>
      mocks.query(getFunctionName(ref), args),
  }
})

import { PublicToolFeed } from '../PublicToolFeed'

beforeEach(() => mocks.query.mockReset())

describe('PublicToolFeed', () => {
  it('shows skeletons while loading', () => {
    mocks.query.mockReturnValue(undefined)
    render(<PublicToolFeed />)
    expect(screen.getByTestId('tool-grid-skeleton')).toBeInTheDocument()
  })

  it('reads the public list with no category by default', () => {
    mocks.query.mockReturnValue([])
    render(<PublicToolFeed />)
    expect(mocks.query).toHaveBeenLastCalledWith('tools:listPublic', {})
  })

  it('renders a card per tool linking to its detail page', () => {
    mocks.query.mockReturnValue([drill, rake])
    render(<PublicToolFeed />)

    const drillLink = screen.getByRole('link', { name: /cordless drill/i })
    expect(drillLink).toHaveAttribute('href', `/tools/${drill._id}`)
    expect(within(drillLink).getByRole('img', { name: 'Cordless drill' })).toHaveAttribute('src', drill.imageUrl)
    expect(within(drillLink).getByText('Power tools')).toBeInTheDocument()

    const rakeLink = screen.getByRole('link', { name: /leaf rake/i })
    expect(rakeLink).toHaveAttribute('href', `/tools/${rake._id}`)
    // No photo: a category placeholder instead of an <img>
    expect(within(rakeLink).queryByRole('img', { name: 'Leaf rake' })).not.toBeInTheDocument()
    expect(within(rakeLink).getByTestId('tool-image-placeholder')).toBeInTheDocument()
  })

  it('never shows owner details or availability', () => {
    mocks.query.mockReturnValue([drill, rake])
    render(<PublicToolFeed />)
    expect(screen.queryByText(/lent by/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/on loan/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/yours/i)).not.toBeInTheDocument()
  })

  it('shows an empty state', () => {
    mocks.query.mockReturnValue([])
    render(<PublicToolFeed />)
    expect(screen.getByText(/no tools listed yet/i)).toBeInTheDocument()
  })

  it('filters by category with the chips', async () => {
    const user = userEvent.setup()
    mocks.query.mockReturnValue([])
    render(<PublicToolFeed />)

    const all = screen.getByRole('button', { name: 'All' })
    expect(all).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: 'Garden' }))
    expect(mocks.query).toHaveBeenLastCalledWith('tools:listPublic', { category: 'garden' })
    expect(screen.getByRole('button', { name: 'Garden' })).toHaveAttribute('aria-pressed', 'true')
    expect(all).toHaveAttribute('aria-pressed', 'false')

    await user.click(all)
    expect(mocks.query).toHaveBeenLastCalledWith('tools:listPublic', {})
  })

  it('says when a category has no tools', async () => {
    const user = userEvent.setup()
    mocks.query.mockReturnValue([])
    render(<PublicToolFeed />)
    await user.click(screen.getByRole('button', { name: 'Camping' }))
    expect(screen.getByText(/no camping tools/i)).toBeInTheDocument()
  })
})
