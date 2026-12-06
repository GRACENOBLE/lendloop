import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  userId: null as string | null,
  currentUser: vi.fn(),
  // Next's redirect throws to stop rendering; so does this one.
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`)
  }),
}))
vi.mock('@clerk/nextjs/server', () => ({
  auth: async () => ({ userId: mocks.userId }),
  currentUser: mocks.currentUser,
}))
vi.mock('next/navigation', () => ({ redirect: mocks.redirect }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))

import { requireSignedIn } from './server'

beforeEach(() => {
  mocks.userId = null
  vi.clearAllMocks()
})

describe('requireSignedIn', () => {
  it("returns the signed-in user's id, from the session alone, with no call to Clerk's API", async () => {
    mocks.userId = 'user_123'
    await expect(requireSignedIn()).resolves.toBe('user_123')
    expect(mocks.currentUser).not.toHaveBeenCalled()
    expect(mocks.redirect).not.toHaveBeenCalled()
  })

  it('sends a signed-out visitor to /login', async () => {
    await expect(requireSignedIn()).rejects.toThrow('NEXT_REDIRECT /login')
    expect(mocks.redirect).toHaveBeenCalledWith('/login')
  })
})
