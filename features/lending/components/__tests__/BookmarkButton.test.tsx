import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toolId } from './fixtures'

const mocks = vi.hoisted(() => ({
  auth: { isLoading: false, isAuthenticated: true },
  bookmarkIds: [] as string[] | undefined,
  queryArgs: vi.fn(),
  add: vi.fn(),
  remove: vi.fn(),
  push: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock('convex/react', async () => {
  const { getFunctionName } = await import('convex/server')
  const withOptimisticUpdate = (fn: () => unknown) => Object.assign(fn, { withOptimisticUpdate: () => fn })
  return {
    useConvexAuth: () => mocks.auth,
    useQuery: (ref: Parameters<typeof getFunctionName>[0], args: unknown) => {
      mocks.queryArgs(getFunctionName(ref), args)
      return args === 'skip' ? undefined : mocks.bookmarkIds
    },
    useMutation: (ref: Parameters<typeof getFunctionName>[0]) => {
      const name = getFunctionName(ref)
      if (name === 'bookmarks:add') return withOptimisticUpdate(mocks.add)
      if (name === 'bookmarks:remove') return withOptimisticUpdate(mocks.remove)
      throw new Error(`unexpected mutation ${name}`)
    },
  }
})
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }))
vi.mock('sonner', () => ({ toast: mocks.toast }))

import { TooltipProvider } from '@/components/ui/tooltip'
const posthog = vi.hoisted(() => ({ capture: vi.fn() }))
vi.mock('posthog-js', () => ({ default: posthog }))

import { BookmarkButton } from '../BookmarkButton'

const drillId = toolId(1)

beforeEach(() => {
  vi.clearAllMocks()
  mocks.auth = { isLoading: false, isAuthenticated: true }
  mocks.bookmarkIds = []
  mocks.add.mockResolvedValue(null)
  mocks.remove.mockResolvedValue(null)
})

const button = () => screen.getByRole('button', { name: 'Save Cordless drill' })
const renderButton = () =>
  render(<BookmarkButton toolId={drillId} toolName="Cordless drill" />, { wrapper: TooltipProvider })

describe('BookmarkButton', () => {
  it("is as tall as a badge (h-5), with the icon filling it and no padding, and a wider tap area", () => {
    renderButton()
    expect(button()).toHaveClass('size-5', 'p-0', 'after:-inset-2')
    expect(button().querySelector('svg')).toHaveClass('size-full')
  })

  it('is named after the tool and not pressed when the tool is not bookmarked', () => {
    renderButton()
    expect(button()).toHaveAttribute('aria-pressed', 'false')
    expect(mocks.queryArgs).toHaveBeenCalledWith('bookmarks:myBookmarkIds', {})
  })

  it('bookmarks the tool when signed in', async () => {
    renderButton()
    await userEvent.click(button())
    expect(mocks.add).toHaveBeenCalledWith({ toolId: drillId })
    expect(mocks.remove).not.toHaveBeenCalled()
    await waitFor(() => expect(posthog.capture).toHaveBeenCalledWith('bookmark_toggled', { saved: true }))
  })

  it('is pressed for a bookmarked tool, and removes the bookmark', async () => {
    mocks.bookmarkIds = [drillId]
    renderButton()
    expect(button()).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(button())
    expect(mocks.remove).toHaveBeenCalledWith({ toolId: drillId })
    expect(mocks.add).not.toHaveBeenCalled()
    await waitFor(() => expect(posthog.capture).toHaveBeenCalledWith('bookmark_toggled', { saved: false }))
  })

  it('says so when saving fails', async () => {
    mocks.add.mockRejectedValue(new Error('offline'))
    renderButton()
    await userEvent.click(button())
    expect(mocks.toast.error).toHaveBeenCalled()
    expect(posthog.capture).not.toHaveBeenCalled()
  })

  it('sends signed-out visitors to sign in, coming back to bookmark the tool on its page', async () => {
    mocks.auth = { isLoading: false, isAuthenticated: false }
    renderButton()
    expect(mocks.queryArgs).toHaveBeenCalledWith('bookmarks:myBookmarkIds', 'skip')
    expect(button()).toHaveAttribute('aria-pressed', 'false')

    await userEvent.click(button())

    expect(mocks.add).not.toHaveBeenCalled()
    const url = new URL(mocks.push.mock.calls[0][0], window.location.origin)
    expect(url.pathname).toBe('/login')
    expect(url.searchParams.get('redirect_url')).toBe(`${window.location.origin}/tools/${drillId}?bookmark=1`)
  })

  it('waits while sign-in is still being checked', () => {
    mocks.auth = { isLoading: true, isAuthenticated: false }
    renderButton()
    expect(button()).toBeDisabled()
  })

  it('names its action in a tooltip on hover', async () => {
    renderButton()
    await userEvent.hover(button())
    expect(await screen.findByRole('tooltip')).toHaveTextContent(/^Save$/)
  })

  it('offers to remove the bookmark in the tooltip once bookmarked', async () => {
    mocks.bookmarkIds = [drillId]
    renderButton()
    await userEvent.hover(button())
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Remove from saved items')
  })
})
