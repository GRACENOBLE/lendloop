import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { withNuqsTestingAdapter, type UrlUpdateEvent } from 'nuqs/adapters/testing'
import { drillSummary, rakeSummary } from './fixtures'

const mocks = vi.hoisted(() => ({ query: vi.fn() }))
vi.mock('convex/react', async () => {
  const { getFunctionName } = await import('convex/server')
  return {
    useConvexAuth: () => ({ isLoading: false, isAuthenticated: true }),
    useQuery: (ref: Parameters<typeof getFunctionName>[0], args: unknown) =>
      mocks.query(getFunctionName(ref), args),
  }
})

vi.mock('../BookmarkButton', () => ({
  BookmarkButton: ({ toolName }: { toolName: string }) => <button type="button">Save {toolName}</button>,
}))

import { ToolBoard } from '../ToolBoard'

beforeEach(() => mocks.query.mockReset())

describe('ToolBoard', () => {
  it('shows skeletons while loading', () => {
    mocks.query.mockReturnValue(undefined)
    render(<ToolBoard />, { wrapper: withNuqsTestingAdapter() })
    expect(screen.getByTestId('tool-grid-skeleton')).toBeInTheDocument()
  })

  it('shows five rows (four columns without a layout to measure), then offers more', async () => {
    const user = userEvent.setup()
    const tools = Array.from({ length: 21 }, (_, i) => ({ ...drillSummary, _id: `tool_${i}`, name: `Tool ${i}` }))
    mocks.query.mockReturnValue(tools)
    render(<ToolBoard />, { wrapper: withNuqsTestingAdapter() })
    expect(mocks.query).toHaveBeenLastCalledWith('tools:list', { limit: 21 })
    expect(screen.getAllByRole('article')).toHaveLength(20)

    await user.click(screen.getByRole('button', { name: 'Load more' }))
    expect(mocks.query).toHaveBeenLastCalledWith('tools:list', { limit: 41 })
  })

  it('offers no more when every tool is shown', () => {
    mocks.query.mockReturnValue([drillSummary, rakeSummary])
    render(<ToolBoard />, { wrapper: withNuqsTestingAdapter() })
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
  })

  it("leaves the category off the cards, as on the home page", () => {
    mocks.query.mockReturnValue([drillSummary, rakeSummary])
    render(<ToolBoard />, { wrapper: withNuqsTestingAdapter() })
    const drillCard = screen.getByRole('link', { name: /cordless drill/i }).closest('article')!
    expect(within(drillCard).queryByText('Power tools')).not.toBeInTheDocument()
  })

  it("puts a bookmark button on other people's tools, not on mine", () => {
    mocks.query.mockReturnValue([drillSummary, rakeSummary])
    render(<ToolBoard />, { wrapper: withNuqsTestingAdapter() })
    expect(screen.getByRole('button', { name: 'Save Cordless drill' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save Leaf rake' })).not.toBeInTheDocument()
  })

  it('shows availability and marks my own tools', () => {
    mocks.query.mockReturnValue([drillSummary, rakeSummary])
    render(<ToolBoard />, { wrapper: withNuqsTestingAdapter() })

    const drillLink = screen.getByRole('link', { name: /cordless drill/i })
    expect(drillLink).toHaveAttribute('href', `/tools/${drillSummary._id}`)
    const drillCard = drillLink.closest('article')!
    expect(within(drillCard).getByText('Available')).toBeInTheDocument()
    expect(within(drillCard).queryByText('Yours')).not.toBeInTheDocument()

    const rakeCard = screen.getByRole('link', { name: /leaf rake/i }).closest('article')!
    expect(within(rakeCard).getByText('On loan')).toBeInTheDocument()
    expect(within(rakeCard).getByText('Yours')).toBeInTheDocument()
  })

  it('has no category list or search box of its own (both are in the top bar)', () => {
    mocks.query.mockReturnValue([drillSummary])
    render(<ToolBoard />, { wrapper: withNuqsTestingAdapter() })
    expect(screen.queryByRole('group', { name: 'Categories' })).not.toBeInTheDocument()
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  })

  it('reads several categories from the URL', () => {
    mocks.query.mockReturnValue([])
    render(<ToolBoard />, { wrapper: withNuqsTestingAdapter({ searchParams: '?category=garden,kitchen' }) })
    expect(mocks.query).toHaveBeenLastCalledWith('tools:list', { categories: ['garden', 'kitchen'], limit: 21 })
  })

  it('ignores an unknown category in the URL', () => {
    mocks.query.mockReturnValue([])
    render(<ToolBoard />, { wrapper: withNuqsTestingAdapter({ searchParams: '?category=boats' }) })
    expect(mocks.query).toHaveBeenLastCalledWith('tools:list', { limit: 21 })
  })

  it('searches with ?q= alongside the categories', () => {
    mocks.query.mockReturnValue([])
    render(<ToolBoard />, { wrapper: withNuqsTestingAdapter({ searchParams: '?category=garden&q=rake' }) })
    expect(mocks.query).toHaveBeenLastCalledWith('tools:list', { categories: ['garden'], search: 'rake', limit: 21 })
  })

  it('says when the picked categories have no tools and can clear them', async () => {
    const user = userEvent.setup()
    const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>()
    mocks.query.mockReturnValue([])
    render(<ToolBoard />, {
      wrapper: withNuqsTestingAdapter({ searchParams: '?category=garden,kitchen', onUrlUpdate }),
    })
    expect(screen.getByText('No garden or kitchen tools yet.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(onUrlUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ queryString: '' }))
  })

  it('says when nothing matches the search and can clear it', async () => {
    const user = userEvent.setup()
    const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>()
    mocks.query.mockReturnValue([])
    render(<ToolBoard />, { wrapper: withNuqsTestingAdapter({ searchParams: '?q=kayak', onUrlUpdate }) })
    expect(screen.getByText(/no tools match “kayak”/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /clear search/i }))
    expect(onUrlUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ queryString: '' }))
    expect(mocks.query).toHaveBeenLastCalledWith('tools:list', { limit: 21 })
  })

  it('invites the first listing when the board is empty', () => {
    mocks.query.mockReturnValue([])
    render(<ToolBoard />, { wrapper: withNuqsTestingAdapter() })
    expect(screen.getByText(/no tools listed yet/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /list a tool/i })).toHaveAttribute('href', '/listings/new')
  })
})
