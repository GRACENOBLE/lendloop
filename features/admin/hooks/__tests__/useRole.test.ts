import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook } from '@testing-library/react'

const mocks = vi.hoisted(() => ({ query: vi.fn() }))
vi.mock('convex/react', async () => {
  const { getFunctionName } = await import('convex/server')
  return {
    useConvexAuth: () => ({ isLoading: false, isAuthenticated: true }),
    useQuery: (ref: Parameters<typeof getFunctionName>[0], args: unknown) => mocks.query(getFunctionName(ref), args),
  }
})

import { useRole } from '../useRole'

beforeEach(() => mocks.query.mockReset())

describe('useRole', () => {
  it('reads users.me, and is undefined while it loads', () => {
    mocks.query.mockReturnValue(undefined)
    expect(renderHook(() => useRole()).result.current).toBeUndefined()
    expect(mocks.query).toHaveBeenCalledWith('users:me', {})
  })

  it('is the role from users.me', () => {
    mocks.query.mockReturnValue({ role: 'admin' })
    expect(renderHook(() => useRole()).result.current).toBe('admin')
  })

  it('is user when signed out', () => {
    mocks.query.mockReturnValue(null)
    expect(renderHook(() => useRole()).result.current).toBe('user')
  })
})
