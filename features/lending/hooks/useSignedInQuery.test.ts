import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'

const mocks = vi.hoisted(() => ({
  auth: { isLoading: false, isAuthenticated: true },
  query: vi.fn(),
}))
vi.mock('convex/react', async () => {
  const { getFunctionName } = await import('convex/server')
  return {
    useConvexAuth: () => mocks.auth,
    useQuery: (ref: Parameters<typeof getFunctionName>[0], args: unknown) =>
      mocks.query(getFunctionName(ref), args),
  }
})

import { api } from '@/convex/_generated/api'
import { useSignedInQuery } from './useSignedInQuery'

beforeEach(() => {
  mocks.query.mockReset()
  mocks.auth = { isLoading: false, isAuthenticated: true }
})

describe('useSignedInQuery', () => {
  it('skips the query until Convex has the Clerk token', () => {
    mocks.auth = { isLoading: true, isAuthenticated: false }
    mocks.query.mockReturnValue(undefined)
    const { result } = renderHook(() => useSignedInQuery(api.tools.list, { categories: ['garden'] }))
    expect(mocks.query).toHaveBeenCalledWith('tools:list', 'skip')
    expect(result.current).toBeUndefined()
  })

  it('runs the query once auth has settled', () => {
    mocks.query.mockReturnValue([])
    const { result } = renderHook(() => useSignedInQuery(api.tools.list, { categories: ['garden'] }))
    expect(mocks.query).toHaveBeenCalledWith('tools:list', { categories: ['garden'] })
    expect(result.current).toEqual([])
  })

  it('still runs when Convex settles as signed out, so pages can show their empty state', () => {
    mocks.auth = { isLoading: false, isAuthenticated: false }
    mocks.query.mockReturnValue(null)
    renderHook(() => useSignedInQuery(api.tools.myListings, {}))
    expect(mocks.query).toHaveBeenCalledWith('tools:myListings', {})
  })
})
