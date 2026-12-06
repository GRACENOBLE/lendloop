import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { withNuqsTestingAdapter, type UrlUpdateEvent } from 'nuqs/adapters/testing'
import type { Id } from '@/convex/_generated/dataModel'

const mocks = vi.hoisted(() => ({
  auth: { isLoading: false, isAuthenticated: true },
  add: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock('convex/react', () => ({
  useConvexAuth: () => mocks.auth,
  useMutation: () => mocks.add,
}))
vi.mock('sonner', () => ({ toast: mocks.toast }))

import { useBookmarkAfterSignIn } from './useBookmarkAfterSignIn'

const toolId = 'jd7f3c2kx0b9q8w1m6v5n4p3r2s1t0a1' as Id<'tools'>

function run(searchParams: string, toolName: string | undefined) {
  const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>()
  const hook = renderHook(({ name }) => useBookmarkAfterSignIn(toolId, name), {
    initialProps: { name: toolName },
    wrapper: withNuqsTestingAdapter({ searchParams, onUrlUpdate }),
  })
  return { ...hook, onUrlUpdate }
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.auth = { isLoading: false, isAuthenticated: true }
  mocks.add.mockResolvedValue(null)
})

describe('useBookmarkAfterSignIn', () => {
  it('bookmarks once with ?bookmark=1, then replaces the URL without it', async () => {
    const { onUrlUpdate, rerender } = run('?bookmark=1', 'Cordless drill')
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled())
    rerender({ name: 'Cordless drill' })

    expect(mocks.add).toHaveBeenCalledTimes(1)
    expect(mocks.add).toHaveBeenCalledWith({ toolId })
    expect(mocks.toast.success).toHaveBeenCalledWith('Bookmarked Cordless drill')
    const update = onUrlUpdate.mock.calls.at(-1)?.[0]
    expect(update?.queryString).toBe('')
    expect(update?.options.history).toBe('replace')
  })

  it('waits for the tool (or skips your own, passed as undefined)', () => {
    run('?bookmark=1', undefined)
    expect(mocks.add).not.toHaveBeenCalled()
  })

  it('waits until Convex sees the sign-in', () => {
    mocks.auth = { isLoading: true, isAuthenticated: false }
    run('?bookmark=1', 'Cordless drill')
    expect(mocks.add).not.toHaveBeenCalled()
  })

  it('ignores other values of the parameter', () => {
    run('?bookmark=yes', 'Cordless drill')
    expect(mocks.add).not.toHaveBeenCalled()
  })

  it('reports a failure and still drops the parameter', async () => {
    mocks.add.mockRejectedValue(new Error('offline'))
    const { onUrlUpdate } = run('?bookmark=1', 'Cordless drill')
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled())
    expect(mocks.toast.error).toHaveBeenCalled()
  })
})
