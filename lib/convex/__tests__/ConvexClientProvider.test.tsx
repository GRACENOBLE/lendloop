import { render, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  process.env.NEXT_PUBLIC_CONVEX_URL = 'https://test.convex.cloud'
  return {
    useConvexAuth: vi.fn(),
    storeUser: vi.fn(),
    identify: vi.fn(),
    reset: vi.fn(),
    providerProps: null as null | Record<string, unknown>,
  }
})

vi.mock('@clerk/nextjs', () => ({
  useAuth: () => ({}),
  useUser: () => ({ isLoaded: true, isSignedIn: false, user: null }),
}))
vi.mock('convex/react', () => ({
  ConvexReactClient: class {},
  useConvexAuth: mocks.useConvexAuth,
  useMutation: () => mocks.storeUser,
}))
vi.mock('convex/react-clerk', () => ({
  ConvexProviderWithClerk: ({ children, ...props }: { children: React.ReactNode }) => {
    mocks.providerProps = props
    return children
  },
}))
vi.mock('posthog-js', () => ({ default: { identify: mocks.identify, reset: mocks.reset } }))

import { useAuth } from '@clerk/nextjs'
import { ConvexClientProvider, StoreUserOnSignIn } from '../ConvexClientProvider'

beforeEach(() => {
  vi.clearAllMocks()
  mocks.providerProps = null
})

describe('ConvexClientProvider', () => {
  it("authenticates Convex with Clerk's useAuth", () => {
    mocks.useConvexAuth.mockReturnValue({ isAuthenticated: false, isLoading: false })
    render(
      <ConvexClientProvider>
        <p>child</p>
      </ConvexClientProvider>,
    )
    expect(mocks.providerProps?.useAuth).toBe(useAuth)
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
