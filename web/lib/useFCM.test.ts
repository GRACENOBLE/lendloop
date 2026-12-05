import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'

const mocks = vi.hoisted(() => ({
  requestPermissionAndGetToken: vi.fn(),
  onForegroundMessage: vi.fn(),
  useConvexAuth: vi.fn(),
  registerFcmToken: vi.fn(),
}))

vi.mock('@/lib/fcm', () => ({
  requestPermissionAndGetToken: mocks.requestPermissionAndGetToken,
  onForegroundMessage: mocks.onForegroundMessage,
}))
vi.mock('convex/react', () => ({
  useConvexAuth: mocks.useConvexAuth,
  useMutation: () => mocks.registerFcmToken,
}))

import { useFCM } from './useFCM'

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

beforeEach(() => {
  vi.clearAllMocks()
  mocks.onForegroundMessage.mockReturnValue(vi.fn())
  mocks.useConvexAuth.mockReturnValue({ isAuthenticated: true, isLoading: false })
  mocks.registerFcmToken.mockResolvedValue('token-id')
})

describe('useFCM', () => {
  it('waits for Convex sign-in before asking for permission', async () => {
    mocks.useConvexAuth.mockReturnValue({ isAuthenticated: false, isLoading: false })
    renderHook(() => useFCM())
    await flush()
    expect(mocks.requestPermissionAndGetToken).not.toHaveBeenCalled()
  })

  it('does not register when there is no token', async () => {
    mocks.requestPermissionAndGetToken.mockResolvedValue(null)
    renderHook(() => useFCM())
    await flush()
    expect(mocks.registerFcmToken).not.toHaveBeenCalled()
  })

  it('registers the token as a web token once signed in', async () => {
    mocks.requestPermissionAndGetToken.mockResolvedValue('test-token')
    renderHook(() => useFCM())
    await waitFor(() =>
      expect(mocks.registerFcmToken).toHaveBeenCalledWith({ token: 'test-token', platform: 'web' }),
    )
  })

  it('does not register if unmounted before the token arrives', async () => {
    let resolveToken!: (token: string) => void
    mocks.requestPermissionAndGetToken.mockReturnValue(new Promise((resolve) => (resolveToken = resolve)))
    const { unmount } = renderHook(() => useFCM())
    unmount()
    resolveToken('late-token')
    await flush()
    expect(mocks.registerFcmToken).not.toHaveBeenCalled()
  })

  it('logs registration failures instead of throwing', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    mocks.requestPermissionAndGetToken.mockResolvedValue('test-token')
    mocks.registerFcmToken.mockRejectedValue(new Error('boom'))
    renderHook(() => useFCM())
    await waitFor(() =>
      expect(consoleError).toHaveBeenCalledWith('FCM token registration error:', expect.any(Error)),
    )
    consoleError.mockRestore()
  })

  it('subscribes to foreground messages when onMessage is provided, even signed out', () => {
    mocks.useConvexAuth.mockReturnValue({ isAuthenticated: false, isLoading: false })
    const handler = vi.fn()
    renderHook(() => useFCM({ onMessage: handler }))
    expect(mocks.onForegroundMessage).toHaveBeenCalledWith(handler)
  })

  it('unsubscribes from foreground messages on unmount', () => {
    const unsub = vi.fn()
    mocks.onForegroundMessage.mockReturnValue(unsub)
    mocks.requestPermissionAndGetToken.mockResolvedValue(null)
    const { unmount } = renderHook(() => useFCM({ onMessage: vi.fn() }))
    unmount()
    expect(unsub).toHaveBeenCalled()
  })
})
