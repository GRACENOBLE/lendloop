import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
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

import { MyBookmarks } from '../MyBookmarks'

beforeEach(() => mocks.query.mockReset())

describe('MyBookmarks', () => {
  it('shows skeletons while my bookmarks load', () => {
    mocks.query.mockReturnValue(undefined)
    render(<MyBookmarks />)
    expect(mocks.query).toHaveBeenCalledWith('bookmarks:myBookmarks', {})
    expect(screen.getByTestId('tool-grid-skeleton')).toBeInTheDocument()
  })

  it('explains bookmarks when there are none, and points to the board', () => {
    mocks.query.mockReturnValue([])
    render(<MyBookmarks />)
    expect(screen.getByText(/no bookmarks yet/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /browse the board/i })).toHaveAttribute('href', '/tools')
  })

  it('shows each bookmarked tool with its availability and a way to un-bookmark it', () => {
    mocks.query.mockReturnValue([drillSummary, { ...rakeSummary, isMine: false }])
    render(<MyBookmarks />)

    const drill = screen.getByRole('link', { name: /cordless drill/i })
    expect(drill).toHaveAttribute('href', `/tools/${drillSummary._id}`)
    expect(within(drill.closest('article')!).getByText('Available')).toBeInTheDocument()
    expect(within(screen.getByRole('link', { name: /leaf rake/i }).closest('article')!).getByText('On loan')).toBeInTheDocument()

    expect(screen.getByRole('button', { name: 'Bookmark Cordless drill' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Bookmark Leaf rake' })).toBeInTheDocument()
  })
})
