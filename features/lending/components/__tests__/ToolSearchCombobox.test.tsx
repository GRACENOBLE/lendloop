import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { withNuqsTestingAdapter } from 'nuqs/adapters/testing'
import { drill, rake } from './fixtures'

const mocks = vi.hoisted(() => ({ query: vi.fn(), push: vi.fn() }))
vi.mock('convex/react', async () => {
  const { getFunctionName } = await import('convex/server')
  return {
    useConvexAuth: () => ({ isLoading: false, isAuthenticated: true }),
    useQuery: (ref: Parameters<typeof getFunctionName>[0], args: unknown) =>
      mocks.query(getFunctionName(ref), args),
  }
})
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }))
// Suggest on every keystroke in tests; the debounce has its own tests.
vi.mock('@/lib/useDebouncedValue', () => ({ useDebouncedValue: <T,>(value: T) => value }))

import { ToolSearchCombobox } from '../ToolSearchCombobox'

beforeEach(() => {
  mocks.query.mockReset()
  mocks.push.mockReset()
  mocks.query.mockImplementation((_name: string, args: unknown) => (args === 'skip' ? undefined : [drill, rake]))
})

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
    expect(mocks.query).toHaveBeenLastCalledWith('tools:suggest', 'skip')
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('suggests matching tools as you type, then a row to search the board', async () => {
    const { user, box } = setup()
    await user.type(box, 'dr')
    expect(mocks.query).toHaveBeenLastCalledWith('tools:suggest', { search: 'dr' })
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
    expect(mocks.query).toHaveBeenLastCalledWith('tools:suggest', { search: 'r', categories: ['garden'] })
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
    expect(mocks.push).not.toHaveBeenCalled()
  })

  it('searches the board on Enter when no suggestion is highlighted', async () => {
    const { user, box, onSearch } = setup()
    await user.type(box, 'tile saw{Enter}')
    expect(onSearch).toHaveBeenCalledWith('tile saw')
    expect(mocks.push).not.toHaveBeenCalled()
  })

  it('searches the board on Enter in a blank box, as before', async () => {
    const { user, box, onSearch } = setup()
    await user.click(box)
    await user.keyboard('{Enter}')
    expect(onSearch).toHaveBeenCalledWith('')
  })
})
