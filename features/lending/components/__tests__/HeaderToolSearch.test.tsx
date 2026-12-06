import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { withNuqsTestingAdapter, type UrlUpdateEvent } from 'nuqs/adapters/testing'

const nav = vi.hoisted(() => ({ pathname: '/tools', push: vi.fn() }))
vi.mock('next/navigation', () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ push: nav.push }),
}))
// No suggestions: these tests cover searching the board (see ToolSearchCombobox.test.tsx).
vi.mock('convex/react', () => ({
  useConvexAuth: () => ({ isLoading: false, isAuthenticated: true }),
  useQuery: () => [],
}))

import { HeaderToolSearch } from '../HeaderToolSearch'

beforeEach(() => {
  nav.pathname = '/tools'
  nav.push.mockReset()
})

function setup(searchParams = '') {
  const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>()
  render(<HeaderToolSearch />, { wrapper: withNuqsTestingAdapter({ searchParams, onUrlUpdate }) })
  return { onUrlUpdate, box: screen.getByRole('combobox', { name: /search tools/i }) }
}

describe('HeaderToolSearch', () => {
  it('filters the board in place, keeping its category', async () => {
    const user = userEvent.setup()
    const { box, onUrlUpdate } = setup('?category=garden')
    await user.type(box, 'rake{Enter}')
    expect(onUrlUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ queryString: '?category=garden&q=rake' }))
    expect(nav.push).not.toHaveBeenCalled()
  })

  it('shows the board search from the URL', () => {
    const { box } = setup('?q=tent')
    expect(box).toHaveValue('tent')
  })

  it('opens the board with the results from any other page', async () => {
    const user = userEvent.setup()
    nav.pathname = '/listings'
    const { box, onUrlUpdate } = setup()
    await user.type(box, ' tile saw {Enter}')
    expect(nav.push).toHaveBeenCalledWith('/tools?q=tile%20saw')
    expect(onUrlUpdate).not.toHaveBeenCalled()
  })

  it('opens the whole board when submitted empty from another page', async () => {
    const user = userEvent.setup()
    nav.pathname = '/tools/abc'
    const { box } = setup()
    await user.click(box)
    await user.keyboard('{Enter}')
    expect(nav.push).toHaveBeenCalledWith('/tools')
  })
})

describe('HeaderToolSearch, pages with a breadcrumb', () => {
  it('hides the search and filter on Incoming requests, where the breadcrumb takes the bar', () => {
    nav.pathname = '/incoming'
    const { container } = render(<HeaderToolSearch />, { wrapper: withNuqsTestingAdapter() })
    expect(container).toBeEmptyDOMElement()
  })
})

describe('HeaderToolSearch, category filter', () => {
  it('sits beside the search, with a badge counting the categories on the board', () => {
    setup('?category=garden,kitchen')
    expect(screen.getByRole('button', { name: 'Filter by category, 2 selected' })).toBeInTheDocument()
  })

  it('ticks categories on the board in place, keeping the search', async () => {
    const user = userEvent.setup()
    const { onUrlUpdate } = setup('?q=rake&category=garden')
    await user.click(screen.getByRole('button', { name: /filter by category/i }))
    await user.click(screen.getByRole('menuitemcheckbox', { name: 'Kitchen' }))
    expect(onUrlUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({ queryString: '?q=rake&category=garden,kitchen' }),
    )
    expect(nav.push).not.toHaveBeenCalled()
  })

  it('clears the categories on the board', async () => {
    const user = userEvent.setup()
    const { onUrlUpdate } = setup('?category=garden,kitchen')
    await user.click(screen.getByRole('button', { name: /filter by category/i }))
    await user.click(screen.getByRole('menuitem', { name: 'Clear filters' }))
    expect(onUrlUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ queryString: '' }))
  })

  it('opens the board filtered to a ticked category from any other page', async () => {
    const user = userEvent.setup()
    nav.pathname = '/requests'
    const { onUrlUpdate } = setup()
    await user.click(screen.getByRole('button', { name: /filter by category/i }))
    await user.click(screen.getByRole('menuitemcheckbox', { name: 'Garden' }))
    expect(nav.push).toHaveBeenCalledWith('/tools?category=garden')
    expect(onUrlUpdate).not.toHaveBeenCalled()
  })
})
