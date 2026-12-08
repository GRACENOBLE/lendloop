import { render, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  process.env.NEXT_PUBLIC_CONVEX_URL = 'https://test.convex.cloud'
  return {
    useConvexAuth: vi.fn(),
    storeUser: vi.fn(),
    identify: vi.fn(),
    reset: vi.fn(),
    useUser: vi.fn(),
    providerProps: null as null | Record<string, unknown>,
  }
})

vi.mock('@clerk/nextjs', () => ({
  useAuth: () => ({}),
  useUser: mocks.useUser,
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
import { ConvexClientProvider, IdentifyPostHogUser, StoreUserOnSignIn } from '../ConvexClientProvider'

const signedOut = { isLoaded: true, isSignedIn: false, user: null }
const signedInAs = (id: string, email?: string, fullName?: string) => ({
  isLoaded: true,
  isSignedIn: true,
  user: { id, fullName: fullName ?? null, primaryEmailAddress: email ? { emailAddress: email } : null },
})

beforeEach(() => {
  vi.clearAllMocks()
  mocks.providerProps = null
  mocks.useUser.mockReturnValue(signedOut)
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

describe('IdentifyPostHogUser', () => {
  it('does nothing while Clerk is loading or signed out', () => {
    mocks.useUser.mockReturnValue({ isLoaded: false, isSignedIn: undefined, user: undefined })
    const { rerender } = render(<IdentifyPostHogUser />)
    mocks.useUser.mockReturnValue(signedOut)
    rerender(<IdentifyPostHogUser />)
    expect(mocks.identify).not.toHaveBeenCalled()
    expect(mocks.reset).not.toHaveBeenCalled()
  })

  it('identifies the signed-in user by Clerk id, with email and trimmed name', () => {
    mocks.useUser.mockReturnValue(signedInAs('user_1', 'ada@example.com', '  Ada Lovelace '))
    render(<IdentifyPostHogUser />)
    expect(mocks.identify).toHaveBeenCalledWith('user_1', { email: 'ada@example.com', name: 'Ada Lovelace' })
  })

  it('leaves out an email or name the account does not have', () => {
    mocks.useUser.mockReturnValue(signedInAs('user_1', undefined, '   '))
    render(<IdentifyPostHogUser />)
    expect(mocks.identify).toHaveBeenCalledWith('user_1', {})
  })

  it('identifies a user once, however often it renders', () => {
    mocks.useUser.mockReturnValue(signedInAs('user_1', 'ada@example.com'))
    const { rerender } = render(<IdentifyPostHogUser />)
    // A new user object for the same account, as Clerk gives after a profile update.
    mocks.useUser.mockReturnValue(signedInAs('user_1', 'ada@example.com'))
    rerender(<IdentifyPostHogUser />)
    expect(mocks.identify).toHaveBeenCalledTimes(1)
  })

  it('resets before identifying a different account without a sign-out between', () => {
    mocks.useUser.mockReturnValue(signedInAs('user_1'))
    const { rerender } = render(<IdentifyPostHogUser />)
    mocks.useUser.mockReturnValue(signedInAs('user_2'))
    rerender(<IdentifyPostHogUser />)
    expect(mocks.reset).toHaveBeenCalledTimes(1)
    expect(mocks.identify).toHaveBeenLastCalledWith('user_2', {})
    expect(mocks.reset.mock.invocationCallOrder[0]).toBeLessThan(mocks.identify.mock.invocationCallOrder[1])
  })

  it('identifies again after signing out and back in, without another reset', () => {
    mocks.useUser.mockReturnValue(signedInAs('user_1'))
    const { rerender } = render(<IdentifyPostHogUser />)
    mocks.useUser.mockReturnValue(signedOut)
    rerender(<IdentifyPostHogUser />)
    mocks.useUser.mockReturnValue(signedInAs('user_1'))
    rerender(<IdentifyPostHogUser />)
    expect(mocks.identify).toHaveBeenCalledTimes(2)
    expect(mocks.reset).not.toHaveBeenCalled()
  })
})
