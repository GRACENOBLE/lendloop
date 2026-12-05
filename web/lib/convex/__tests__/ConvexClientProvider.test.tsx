import { act, render, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  process.env.NEXT_PUBLIC_CONVEX_URL = 'https://test.convex.cloud'
  return {
    idTokenListener: null as null | ((user: unknown) => void),
    unsubscribe: vi.fn(),
    useConvexAuth: vi.fn(),
    storeUser: vi.fn(),
  }
})

vi.mock('firebase/auth', () => ({
  onIdTokenChanged: (_auth: unknown, listener: (user: unknown) => void) => {
    mocks.idTokenListener = listener
    return mocks.unsubscribe
  },
}))
vi.mock('@/lib/firebase', () => ({ getFirebaseAuth: () => ({}) }))
vi.mock('convex/react', () => ({
  ConvexReactClient: class {},
  ConvexProviderWithAuth: ({ children }: { children: React.ReactNode }) => children,
  useConvexAuth: mocks.useConvexAuth,
  useMutation: () => mocks.storeUser,
}))

import { StoreUserOnSignIn, useFirebaseAuthForConvex } from '../ConvexClientProvider'

beforeEach(() => {
  vi.clearAllMocks()
  mocks.idTokenListener = null
})

describe('useFirebaseAuthForConvex', () => {
  it('is loading until Firebase reports the session', () => {
    const { result } = renderHook(() => useFirebaseAuthForConvex())
    expect(result.current).toMatchObject({ isLoading: true, isAuthenticated: false })
  })

  it('reports signed out and returns no token without a user', async () => {
    const { result } = renderHook(() => useFirebaseAuthForConvex())
    act(() => mocks.idTokenListener!(null))
    expect(result.current).toMatchObject({ isLoading: false, isAuthenticated: false })
    expect(await result.current.fetchAccessToken({ forceRefreshToken: false })).toBeNull()
  })

  it('returns the Firebase ID token, forcing a refresh when Convex asks', async () => {
    const getIdToken = vi.fn(async (force?: boolean) => (force ? 'fresh-token' : 'cached-token'))
    const { result } = renderHook(() => useFirebaseAuthForConvex())
    act(() => mocks.idTokenListener!({ getIdToken }))

    expect(result.current.isAuthenticated).toBe(true)
    expect(await result.current.fetchAccessToken({ forceRefreshToken: false })).toBe('cached-token')
    expect(await result.current.fetchAccessToken({ forceRefreshToken: true })).toBe('fresh-token')
  })

  it('unsubscribes from Firebase on unmount', () => {
    const { unmount } = renderHook(() => useFirebaseAuthForConvex())
    unmount()
    expect(mocks.unsubscribe).toHaveBeenCalled()
  })
})

describe('StoreUserOnSignIn', () => {
  it('does nothing while signed out', () => {
    mocks.useConvexAuth.mockReturnValue({ isAuthenticated: false, isLoading: false })
    render(<StoreUserOnSignIn />)
    expect(mocks.storeUser).not.toHaveBeenCalled()
  })

  it('stores the user once authenticated', async () => {
    mocks.useConvexAuth.mockReturnValue({ isAuthenticated: true, isLoading: false })
    mocks.storeUser.mockResolvedValue('user-id')
    render(<StoreUserOnSignIn />)
    await waitFor(() => expect(mocks.storeUser).toHaveBeenCalledWith({}))
  })

  it('logs instead of throwing when storing fails', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    mocks.useConvexAuth.mockReturnValue({ isAuthenticated: true, isLoading: false })
    mocks.storeUser.mockRejectedValue(new Error('boom'))
    render(<StoreUserOnSignIn />)
    await waitFor(() => expect(consoleError).toHaveBeenCalledWith('Failed to store Convex user:', expect.any(Error)))
    consoleError.mockRestore()
  })
})
