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
  BookmarkButton: ({ toolName }: { toolName: string }) => <button type="button">Bookmark {toolName}</button>,
}))

import { ToolBoard } from '../ToolBoard'

beforeEach(() => mocks.query.mockReset())

describe('ToolBoard', () => {
  it('shows skeletons while loading', () => {
    mocks.query.mockReturnValue(undefined)
    render(<ToolBoard />, { wrapper: withNuqsTestingAdapter() })
    expect(screen.getByTestId('tool-grid-skeleton')).toBeInTheDocument()
  })

  it('shows each card\'s category', () => {
    mocks.query.mockReturnValue([drillSummary, rakeSummary])
    render(<ToolBoard />, { wrapper: withNuqsTestingAdapter() })
    const drillCard = screen.getByRole('link', { name: /cordless drill/i })
    expect(within(drillCard).getByText('Power tools')).toBeInTheDocument()
  })

  it("puts a bookmark button on other people's tools, not on mine", () => {
    mocks.query.mockReturnValue([drillSummary, rakeSummary])
    render(<ToolBoard />, { wrapper: withNuqsTestingAdapter() })
    expect(screen.getByRole('button', { name: 'Bookmark Cordless drill' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Bookmark Leaf rake' })).not.toBeInTheDocument()
  })

  it('shows availability and marks my own tools', () => {
    mocks.query.mockReturnValue([drillSummary, rakeSummary])
    render(<ToolBoard />, { wrapper: withNuqsTestingAdapter() })

    const drillCard = screen.getByRole('link', { name: /cordless drill/i })
    expect(drillCard).toHaveAttribute('href', `/tools/${drillSummary._id}`)
    expect(within(drillCard).getByText('Available')).toBeInTheDocument()
    expect(within(drillCard).queryByText('Yours')).not.toBeInTheDocument()

    const rakeCard = screen.getByRole('link', { name: /leaf rake/i })
    expect(within(rakeCard).getByText('On loan')).toBeInTheDocument()
    expect(within(rakeCard).getByText('Yours')).toBeInTheDocument()
  })

  it('reads the category from the URL', () => {
    mocks.query.mockReturnValue([])
    render(<ToolBoard />, { wrapper: withNuqsTestingAdapter({ searchParams: '?category=garden' }) })
    expect(mocks.query).toHaveBeenLastCalledWith('tools:list', { category: 'garden' })
    expect(screen.getByRole('button', { name: /^garden/i })).toHaveAttribute('aria-pressed', 'true')
  })

  it('ignores an unknown category in the URL', () => {
    mocks.query.mockReturnValue([])
    render(<ToolBoard />, { wrapper: withNuqsTestingAdapter({ searchParams: '?category=boats' }) })
    expect(mocks.query).toHaveBeenLastCalledWith('tools:list', {})
  })

  it('writes the chosen category to the URL', async () => {
    const user = userEvent.setup()
    const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>()
    mocks.query.mockReturnValue([])
    render(<ToolBoard />, { wrapper: withNuqsTestingAdapter({ onUrlUpdate }) })

    await user.click(screen.getByRole('button', { name: /^kitchen/i }))
    expect(onUrlUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ queryString: '?category=kitchen' }))
    expect(mocks.query).toHaveBeenLastCalledWith('tools:list', { category: 'kitchen' })

    await user.click(screen.getByRole('button', { name: /^all tools/i }))
    expect(onUrlUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ queryString: '' }))
  })

  it('searches with ?q= alongside the category', () => {
    mocks.query.mockReturnValue([])
    render(<ToolBoard />, { wrapper: withNuqsTestingAdapter({ searchParams: '?category=garden&q=rake' }) })
    expect(mocks.query).toHaveBeenLastCalledWith('tools:list', { category: 'garden', search: 'rake' })
    // The search box itself is in the top bar (HeaderToolSearch).
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  })

  it('says when nothing matches the search and can clear it', async () => {
    const user = userEvent.setup()
    const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>()
    mocks.query.mockReturnValue([])
    render(<ToolBoard />, { wrapper: withNuqsTestingAdapter({ searchParams: '?q=kayak', onUrlUpdate }) })
    expect(screen.getByText(/no tools match “kayak”/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /clear search/i }))
    expect(onUrlUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ queryString: '' }))
    expect(mocks.query).toHaveBeenLastCalledWith('tools:list', {})
  })

  it('invites the first listing when the board is empty', () => {
    mocks.query.mockReturnValue([])
    render(<ToolBoard />, { wrapper: withNuqsTestingAdapter() })
    expect(screen.getByText(/no tools listed yet/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /list a tool/i })).toHaveAttribute('href', '/listings/new')
  })
})
