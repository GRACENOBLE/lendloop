// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

type Handler = (auth: FakeAuth, req: NextRequest) => Promise<Response | void>
interface FakeAuth {
  (): Promise<{ userId: string | null }>
  protect: () => Promise<void>
}

// Run the proxy's own handler: Clerk's wrapper is stubbed to hand it back, and its route
// matcher to a plain prefix match on the patterns the proxy passes.
vi.mock('@clerk/nextjs/server', () => ({
  clerkMiddleware: (handler: Handler) => handler,
  createRouteMatcher: (patterns: string[]) => (req: NextRequest) =>
    patterns.some((pattern) => new RegExp(`^${pattern.replace('(.*)', '.*')}$`).test(req.nextUrl.pathname)),
}))

import proxy from '../proxy'

const handler = proxy as unknown as Handler
let protect: ReturnType<typeof vi.fn<() => Promise<void>>>

function authAs(userId: string | null): FakeAuth {
  return Object.assign(async () => ({ userId }), { protect })
}

beforeEach(() => {
  protect = vi.fn(async () => {})
})

describe('proxy', () => {
  it('sends signed-in visitors from the home page to the board', async () => {
    const res = await handler(authAs('user_1'), new NextRequest('http://localhost:3000/'))
    expect(res?.status).toBe(307)
    expect(res?.headers.get('location')).toBe('http://localhost:3000/tools')
  })

  it('keeps the search and categories, which the board reads too', async () => {
    const res = await handler(authAs('user_1'), new NextRequest('http://localhost:3000/?q=drill&category=garden'))
    expect(res?.headers.get('location')).toBe('http://localhost:3000/tools?q=drill&category=garden')
  })

  it('shows the home page to signed-out visitors', async () => {
    const res = await handler(authAs(null), new NextRequest('http://localhost:3000/'))
    expect(res).toBeUndefined()
    expect(protect).not.toHaveBeenCalled()
  })

  it('still asks for sign-in on protected pages, and leaves public ones alone', async () => {
    await handler(authAs(null), new NextRequest('http://localhost:3000/tools'))
    expect(protect).toHaveBeenCalledOnce()
    await handler(authAs(null), new NextRequest('http://localhost:3000/admin/loans'))
    expect(protect).toHaveBeenCalledTimes(2)
    const res = await handler(authAs('user_1'), new NextRequest('http://localhost:3000/login'))
    expect(res).toBeUndefined()
    expect(protect).toHaveBeenCalledTimes(2)
  })
})
