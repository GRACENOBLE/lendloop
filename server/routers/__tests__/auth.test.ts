import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { NextRequest } from 'next/server'
import { appRouter } from '../_app'
import { createTRPCContext } from '../../trpc'

const mockAuth = vi.hoisted(() => vi.fn())
vi.mock('@clerk/nextjs/server', () => ({ auth: mockAuth }))

function makeContext(userId: string | null) {
  mockAuth.mockResolvedValue({ userId })
  return createTRPCContext({ req: new Request('http://localhost/api/trpc') as NextRequest })
}

describe('protectedProcedure', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('throws UNAUTHORIZED when signed out', async () => {
    const caller = appRouter.createCaller(await makeContext(null))
    await expect(caller.auth.session()).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
  })

  it('returns the Clerk user id when signed in', async () => {
    const caller = appRouter.createCaller(await makeContext('user_123'))
    await expect(caller.auth.session()).resolves.toEqual({ authenticated: true, userId: 'user_123' })
  })
})

describe('createTRPCContext', () => {
  it('reads the caller from Clerk', async () => {
    const ctx = await makeContext('user_abc')
    expect(ctx.userId).toBe('user_abc')
    expect(mockAuth).toHaveBeenCalled()
  })
})
