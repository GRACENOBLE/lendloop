import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const mocks = vi.hoisted(() => ({ query: vi.fn() }))
vi.mock('convex/react', async () => {
  const { getFunctionName } = await import('convex/server')
  return {
    useQuery: (ref: Parameters<typeof getFunctionName>[0], args: unknown) => mocks.query(getFunctionName(ref), args),
  }
})

import { api } from '@/convex/_generated/api'
import type { ToolCategory } from '@/convex/tools'
import { useToolPages } from './useToolPages'

interface BoardProps {
  categories?: ToolCategory[]
  skip?: boolean
  /** The grid's columns, as `grid-template-columns`; none renders no grid to measure. */
  columns?: number
}

function Board({ categories, skip, columns }: BoardProps) {
  const { measureGrid, tools, hasMore, loadingMore, loadMore } = useToolPages(
    api.tools.listPublic,
    categories ? { categories } : {},
    { skip },
  )
  return (
    <div ref={measureGrid}>
      {columns !== undefined && (
        <div data-tool-grid style={{ display: 'grid', gridTemplateColumns: Array(columns).fill('10px').join(' ') }} />
      )}
      <p>{tools === undefined ? 'loading' : `${tools.length} shown`}</p>
      {hasMore && (
        <button type="button" onClick={loadMore}>
          {loadingMore ? 'Loading…' : 'Load more'}
        </button>
      )}
    </div>
  )
}

const someTools = (count: number) => Array.from({ length: count }, (_, i) => ({ _id: `t${i}`, name: `Tool ${i}` }))

/** Answers each `limit` asked for with that many tools, as a new array every call; others load forever. */
function serveLimits(...limits: number[]) {
  mocks.query.mockImplementation((_name: string, args: 'skip' | { limit: number }) =>
    args !== 'skip' && limits.includes(args.limit) ? someTools(args.limit) : undefined,
  )
}

function lastArgs() {
  return mocks.query.mock.calls.at(-1)?.[1]
}

// A block, not an arrow returning the mock: Vitest would call a returned function as cleanup.
beforeEach(() => {
  mocks.query.mockReset()
})
afterEach(() => vi.unstubAllGlobals())

describe('useToolPages', () => {
  it("asks for five rows of the grid's columns, plus one to know whether there are more", () => {
    mocks.query.mockReturnValue(undefined)
    render(<Board columns={3} categories={['garden']} />)
    expect(lastArgs()).toEqual({ categories: ['garden'], limit: 16 })
    expect(screen.getByText('loading')).toBeInTheDocument()
  })

  it('assumes four columns when there is no grid to measure', () => {
    mocks.query.mockReturnValue(undefined)
    render(<Board />)
    expect(lastArgs()).toEqual({ limit: 21 })
  })

  it("assumes four columns when the grid isn't laid out", () => {
    mocks.query.mockReturnValue(undefined)
    render(<Board columns={0} />)
    expect(lastArgs()).toEqual({ limit: 21 })
  })

  it('holds the query while skipped', () => {
    mocks.query.mockReturnValue(undefined)
    render(<Board columns={3} skip />)
    expect(lastArgs()).toBe('skip')
  })

  it('shows whole rows, and offers more only when there are more', () => {
    mocks.query.mockReturnValue(someTools(16))
    const { rerender } = render(<Board columns={3} />)
    expect(screen.getByText('15 shown')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Load more' })).toBeInTheDocument()

    mocks.query.mockReturnValue(someTools(15))
    rerender(<Board columns={3} />)
    expect(screen.getByText('15 shown')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
  })

  it('adds five rows on "Load more", keeping the earlier tools until they arrive', async () => {
    const user = userEvent.setup()
    serveLimits(16)
    const { rerender } = render(<Board columns={3} />)

    await user.click(screen.getByRole('button', { name: 'Load more' }))
    expect(lastArgs()).toEqual({ limit: 31 })
    expect(screen.getByText('15 shown')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Loading…' })).toBeInTheDocument()

    serveLimits(16, 31)
    rerender(<Board columns={3} />)
    expect(screen.getByText('30 shown')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Load more' })).toBeInTheDocument()
    // The earlier page's query is let go once the new one arrives.
    expect(mocks.query.mock.calls.at(-2)?.[1]).toBe('skip')
  })

  it('starts again from five rows when the filters change, without showing the old tools', async () => {
    const user = userEvent.setup()
    mocks.query.mockReturnValue(someTools(16))
    const { rerender } = render(<Board columns={3} />)
    await user.click(screen.getByRole('button', { name: 'Load more' }))
    expect(lastArgs()).toEqual({ limit: 31 })

    mocks.query.mockReturnValue(undefined)
    rerender(<Board columns={3} categories={['kitchen']} />)
    expect(lastArgs()).toEqual({ categories: ['kitchen'], limit: 16 })
    expect(screen.getByText('loading')).toBeInTheDocument()
  })

  it('starts again from five rows when coming back to filters expanded earlier', async () => {
    const user = userEvent.setup()
    mocks.query.mockReturnValue(someTools(16))
    const { rerender } = render(<Board columns={3} />)
    await user.click(screen.getByRole('button', { name: 'Load more' }))
    expect(lastArgs()).toEqual({ limit: 31 })

    rerender(<Board columns={3} categories={['kitchen']} />)
    expect(lastArgs()).toEqual({ categories: ['kitchen'], limit: 16 })
    rerender(<Board columns={3} />)
    expect(lastArgs()).toEqual({ limit: 16 })
  })

  it('follows the column count as the grid resizes, keeping the rows loaded', async () => {
    let resized = () => {}
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resized = callback
        }
        observe() {}
        disconnect() {}
      },
    )
    serveLimits(16)
    const { container } = render(<Board columns={3} />)

    container.querySelector<HTMLElement>('[data-tool-grid]')!.style.gridTemplateColumns = '10px 10px'
    act(() => resized())
    expect(lastArgs()).toEqual({ limit: 11 })
    expect(screen.getByText('15 shown')).toBeInTheDocument()
  })
})
