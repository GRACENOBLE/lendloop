import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { withNuqsTestingAdapter, type UrlUpdateEvent } from 'nuqs/adapters/testing'
import { drill, rake } from './fixtures'

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  push: vi.fn(),
  auth: { isLoading: false, isAuthenticated: true },
}))
vi.mock('convex/react', async () => {
  const { getFunctionName } = await import('convex/server')
  return {
    useConvexAuth: () => mocks.auth,
    useQuery: (ref: Parameters<typeof getFunctionName>[0], args: unknown) =>
      mocks.query(getFunctionName(ref), args),
  }
})
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }))
// Suggest on every keystroke in tests; the debounce has its own tests.
vi.mock('@/lib/useDebouncedValue', () => ({ useDebouncedValue: <T,>(value: T) => value }))

const posthog = vi.hoisted(() => ({ capture: vi.fn() }))
vi.mock('posthog-js', () => ({ default: posthog }))

import { ToolSearchCombobox } from '../ToolSearchCombobox'

beforeEach(() => {
  mocks.auth = { isLoading: false, isAuthenticated: true }
  mocks.query.mockReset()
  mocks.push.mockReset()
  posthog.capture.mockReset()
  mocks.query.mockImplementation((_name: string, args: unknown) => (args === 'skip' ? undefined : [drill, rake]))
})

/** The arguments the last render passed to one query ('skip' when it wasn't asked). */
const lastArgs = (name: string) => mocks.query.mock.calls.filter(([called]) => called === name).at(-1)?.[1]

function setup(searchParams = '') {
  const onSearch = vi.fn()
  const user = userEvent.setup()
  render(<ToolSearchCombobox onSearch={onSearch} />, { wrapper: withNuqsTestingAdapter({ searchParams }) })
  return { user, onSearch, box: screen.getByRole('combobox', { name: /search tools/i }) }
}

describe('ToolSearchCombobox', () => {
  it('is a combobox in a search landmark, showing the search from the URL', () => {
    const { box } = setup('?q=tent')
    expect(screen.getByRole('search')).toContainElement(box)
    expect(box).toHaveValue('tent')
  })

  it('asks for nothing and stays closed while the box is blank', async () => {
    const { user, box } = setup()
    await user.click(box)
    expect(lastArgs('tools:suggest')).toBe('skip')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('suggests matching tools as you type, then a row to search the board', async () => {
    const { user, box } = setup()
    await user.type(box, 'dr')
    expect(lastArgs('tools:suggest')).toEqual({ search: 'dr' })
    expect(lastArgs('tools:suggestPublic')).toBe('skip')
    const options = screen.getAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual([
      expect.stringContaining('Cordless drill'),
      expect.stringContaining('Leaf rake'),
      expect.stringContaining('Search for “dr”'),
    ])
    expect(options[0]).toHaveTextContent('Power tools')
  })

  it('keeps suggestions to the categories picked on the board', async () => {
    const { user, box } = setup('?category=garden')
    await user.type(box, 'r')
    expect(lastArgs('tools:suggest')).toEqual({ search: 'r', categories: ['garden'] })
  })

  it('is muted by default, for a white top bar; white on a muted one (surface="white")', () => {
    const { box } = setup()
    expect(box.closest('[data-slot="input-group"]')).toHaveClass('bg-muted')
  })

  it('can be white, to show on a muted bar', () => {
    render(<ToolSearchCombobox surface="white" />, { wrapper: withNuqsTestingAdapter() })
    const group = screen.getByRole('combobox', { name: /search tools/i }).closest('[data-slot="input-group"]')
    expect(group).toHaveClass('bg-background')
    expect(group).not.toHaveClass('bg-muted')
  })

  it('keeps what was typed when the list closes, from a click outside or Escape', async () => {
    const { user, box } = setup()
    await user.type(box, 'dr')
    await user.keyboard('{Escape}')
    expect(box).toHaveValue('dr')
    await user.click(document.body)
    expect(box).toHaveValue('dr')
  })

  it('keeps what was typed when the list closes, from a click outside or Escape', async () => {
    const { user, box } = setup()
    await user.type(box, 'dr')
    await user.keyboard('{Escape}')
    expect(box).toHaveValue('dr')
    await user.click(document.body)
    expect(box).toHaveValue('dr')
  })

  it('opens a suggested tool when clicked', async () => {
    const { user, box, onSearch } = setup()
    await user.type(box, 'dr')
    await user.click(screen.getByRole('option', { name: /cordless drill/i }))
    expect(mocks.push).toHaveBeenCalledWith(`/tools/${drill._id}`)
    expect(onSearch).not.toHaveBeenCalled()
  })

  it('opens a suggested tool from the keyboard', async () => {
    const { user, box } = setup()
    await user.type(box, 'dr')
    await user.keyboard('{ArrowDown}{Enter}')
    expect(mocks.push).toHaveBeenCalledWith(`/tools/${drill._id}`)
  })

  it('searches the board from the last row', async () => {
    const { user, box, onSearch } = setup()
    await user.type(box, 'dr')
    await user.click(screen.getByRole('option', { name: /search for/i }))
    expect(onSearch).toHaveBeenCalledWith('dr')
    expect(posthog.capture).toHaveBeenCalledWith('tool_search_submitted', { query_length: 2, category_filter_count: 0 })
    expect(mocks.push).not.toHaveBeenCalled()
  })

  it('searches the board on Enter when no suggestion is highlighted', async () => {
    const { user, box, onSearch } = setup()
    await user.type(box, 'tile saw{Enter}')
    expect(onSearch).toHaveBeenCalledWith('tile saw')
    expect(posthog.capture).toHaveBeenCalledWith('tool_search_submitted', { query_length: 8, category_filter_count: 0 })
    expect(mocks.push).not.toHaveBeenCalled()
  })

  it('searches the board on Enter in a blank box, as before', async () => {
    const { user, box, onSearch } = setup()
    await user.click(box)
    await user.keyboard('{Enter}')
    expect(onSearch).toHaveBeenCalledWith('')
    expect(posthog.capture).not.toHaveBeenCalled()
  })

  it('records a search with its length and the number of categories picked, not the words', async () => {
    const { user, box } = setup('?category=garden')
    await user.type(box, '  rake {Enter}')
    expect(posthog.capture).toHaveBeenCalledWith('tool_search_submitted', { query_length: 4, category_filter_count: 1 })
  })
})

describe('ToolSearchCombobox, signed out (the home page)', () => {
  beforeEach(() => {
    mocks.auth = { isLoading: false, isAuthenticated: false }
  })

  it('suggests available tools from the public query, each opening its page (which asks to sign in)', async () => {
    const { user, box } = setup()
    await user.type(box, 'dr')
    expect(lastArgs('tools:suggestPublic')).toEqual({ search: 'dr' })
    expect(lastArgs('tools:suggest')).toBe('skip')
    await user.click(screen.getByRole('option', { name: /cordless drill/i }))
    expect(mocks.push).toHaveBeenCalledWith(`/tools/${drill._id}`)
  })

  it('asks neither query until sign-in has settled', async () => {
    mocks.auth = { isLoading: true, isAuthenticated: false }
    const { user, box } = setup()
    await user.type(box, 'dr')
    expect(lastArgs('tools:suggest')).toBe('skip')
    expect(lastArgs('tools:suggestPublic')).toBe('skip')
  })
})

describe('ToolSearchCombobox in the hero (size lg, no onSearch)', () => {
  function renderHero(searchParams = '') {
    const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>()
    const user = userEvent.setup()
    render(<ToolSearchCombobox size="lg" placeholder="What do you need to borrow?" />, {
      wrapper: withNuqsTestingAdapter({ searchParams, onUrlUpdate }),
    })
    return { user, onUrlUpdate, box: screen.getByRole('combobox', { name: /search tools/i }) }
  }

  it('is the big box: its own placeholder and a Search button', () => {
    const { box } = renderHero()
    expect(box).toHaveAttribute('placeholder', 'What do you need to borrow?')
    expect(screen.getByRole('button', { name: 'Search' })).toHaveAttribute('type', 'submit')
    expect(box.closest('[data-slot="input-group"]')).toHaveClass('h-13', 'pr-1.5')
    // shadcn's end addon pulls a button out by 0.3rem; here it stays inset like the top and
    // bottom: 6px all round in the 52px box (h-10 button).
    const addon = screen.getByRole('button', { name: 'Search' }).parentElement!
    expect(addon).toHaveClass('pr-0', 'has-[>button]:mr-0')
  })

  it('writes ?q= on Search, keeping the other filters, rather than calling onSearch', async () => {
    const { user, box, onUrlUpdate } = renderHero('?category=garden')
    await user.type(box, 'ladder')
    expect(onUrlUpdate).not.toHaveBeenCalled()
    // While the list is open Base UI hides everything but the input and the list from
    // assistive tech (aria-hidden; Enter searches there); a pointer still clicks Search.
    await user.click(screen.getByRole('button', { name: 'Search', hidden: true }))
    expect(onUrlUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ queryString: '?category=garden&q=ladder' }))
  })

  it('writes ?q= on Enter, and clears it when submitted blank', async () => {
    const { user, box, onUrlUpdate } = renderHero('?q=tent')
    await user.clear(box)
    await user.keyboard('{Enter}')
    expect(onUrlUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ queryString: '' }))
  })
})
