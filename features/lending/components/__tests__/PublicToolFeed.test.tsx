import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { withNuqsTestingAdapter, type UrlUpdateEvent } from 'nuqs/adapters/testing'
import type { PublicTool } from '@/convex/tools'
import { drill, rake } from './fixtures'

const mocks = vi.hoisted(() => ({ query: vi.fn() }))
vi.mock('convex/react', async () => {
  const { getFunctionName } = await import('convex/server')
  return {
    useQuery: (ref: Parameters<typeof getFunctionName>[0], args: unknown) =>
      mocks.query(getFunctionName(ref), args),
  }
})

vi.mock('../BookmarkButton', () => ({
  BookmarkButton: ({ toolName }: { toolName: string }) => <button type="button">Save {toolName}</button>,
}))

import { PublicToolFeed } from '../PublicToolFeed'

const counts = {
  total: 2,
  byCategory: { power_tools: 1, hand_tools: 0, garden: 1, kitchen: 0, camping: 0, cleaning: 0, other: 0 },
}

/** Serves `tools` to listPublic and `counts` to publicCategoryCounts. */
function serve(tools: PublicTool[] | undefined, categoryCounts: typeof counts | undefined = counts) {
  mocks.query.mockImplementation((name: string) =>
    name === 'tools:publicCategoryCounts' ? categoryCounts : tools,
  )
}

function lastListArgs() {
  const calls = mocks.query.mock.calls.filter(([name]) => name === 'tools:listPublic')
  return calls.at(-1)?.[1]
}

function setup(searchParams = '') {
  const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>()
  render(<PublicToolFeed intro={<p>Intro links</p>} />, {
    wrapper: withNuqsTestingAdapter({ searchParams, onUrlUpdate }),
  })
  return { onUrlUpdate }
}

beforeEach(() => mocks.query.mockReset())

describe('PublicToolFeed', () => {
  it('shows skeletons while loading', () => {
    serve(undefined, undefined)
    setup()
    expect(screen.getByTestId('tool-grid-skeleton')).toBeInTheDocument()
  })

  it('reads every available tool by default, under "Available now"', () => {
    serve([])
    setup()
    expect(lastListArgs()).toEqual({ limit: 21 })
    expect(screen.getByRole('heading', { level: 2, name: 'Available now' })).toBeInTheDocument()
    expect(screen.getByText('Intro links')).toBeInTheDocument()
  })

  it('renders a card per tool linking to its detail page', () => {
    serve([drill, rake])
    setup()

    const drillLink = screen.getByRole('link', { name: /cordless drill/i })
    expect(drillLink).toHaveAttribute('href', `/tools/${drill._id}`)
    const drillCard = drillLink.closest('article')!
    expect(drillCard.querySelector('img')).toHaveAttribute('src', drill.imageUrl)
    // The home grid leaves the category out; the category list beside it covers that.
    expect(within(drillCard).queryByText('Power tools')).not.toBeInTheDocument()

    const rakeLink = screen.getByRole('link', { name: /leaf rake/i })
    expect(rakeLink).toHaveAttribute('href', `/tools/${rake._id}`)
    // No photo: a category placeholder instead of an <img>
    const rakeCard = rakeLink.closest('article')!
    expect(rakeCard.querySelector('img')).not.toBeInTheDocument()
    expect(within(rakeCard).getByTestId('tool-image-placeholder')).toBeInTheDocument()
  })

  it('shows five rows (four columns without a layout to measure), then offers more', async () => {
    const user = userEvent.setup()
    serve(Array.from({ length: 21 }, (_, i) => ({ ...drill, _id: `tool_${i}` as PublicTool['_id'], name: `Tool ${i}` })))
    setup()
    expect(screen.getAllByRole('article')).toHaveLength(20)

    await user.click(screen.getByRole('button', { name: 'Load more' }))
    expect(lastListArgs()).toEqual({ limit: 41 })
  })

  it('offers no more when every tool is shown', () => {
    serve([drill, rake])
    setup()
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
  })

  it('puts a bookmark button on every card', () => {
    serve([drill, rake])
    setup()
    expect(screen.getByRole('button', { name: 'Save Cordless drill' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save Leaf rake' })).toBeInTheDocument()
  })

  it('never shows owner details or availability', () => {
    serve([drill, rake])
    setup()
    expect(screen.queryByText(/lent by/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/on loan/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/yours/i)).not.toBeInTheDocument()
  })

  it('shows category counts in the category list', () => {
    serve([drill, rake])
    setup()
    const categories = screen.getByRole('group', { name: 'Categories' })
    expect(within(categories).getByRole('button', { name: /^all tools/i })).toHaveTextContent('2 available')
    expect(within(categories).getByRole('button', { name: /^garden/i })).toHaveTextContent('1 available')
  })

  it('shows an empty state', () => {
    serve([])
    setup()
    expect(screen.getByText(/no tools listed yet/i)).toBeInTheDocument()
  })

  it('filters by category through the URL', async () => {
    const user = userEvent.setup()
    serve([])
    const { onUrlUpdate } = setup()

    await user.click(screen.getByRole('button', { name: /^garden/i }))
    expect(lastListArgs()).toEqual({ categories: ['garden'], limit: 21 })
    expect(onUrlUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ queryString: '?category=garden' }))
    expect(screen.getByRole('heading', { level: 2, name: 'Garden' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^all tools/i }))
    expect(lastListArgs()).toEqual({ limit: 21 })
  })

  it('says when a category has no tools', () => {
    serve([])
    setup('?category=camping')
    expect(screen.getByText(/no camping tools/i)).toBeInTheDocument()
  })

  it('searches with ?q= and can clear the search', async () => {
    const user = userEvent.setup()
    serve([drill])
    const { onUrlUpdate } = setup('?q=drill&category=power_tools')
    expect(lastListArgs()).toEqual({ categories: ['power_tools'], search: 'drill', limit: 21 })
    expect(screen.getByRole('heading', { level: 2, name: 'Results for “drill”' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /clear search/i }))
    expect(lastListArgs()).toEqual({ categories: ['power_tools'], limit: 21 })
    expect(onUrlUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ queryString: '?category=power_tools' }))
  })

  it('says when nothing matches the search', () => {
    serve([])
    setup('?q=kayak')
    expect(screen.getByText(/no available tools match “kayak”/i)).toBeInTheDocument()
  })
})
