import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NextRequest } from 'next/server'

const mocks = vi.hoisted(() => ({
  fetchRequestHandler: vi.fn(),
  after: vi.fn(),
  logTrpcRequestCompleted: vi.fn(),
  flushPostHogLogs: vi.fn(),
}))
vi.mock('@trpc/server/adapters/fetch', () => ({ fetchRequestHandler: mocks.fetchRequestHandler }))
vi.mock('next/server', () => ({ after: mocks.after }))
vi.mock('@/lib/posthog-logs', () => ({
  logTrpcRequestCompleted: mocks.logTrpcRequestCompleted,
  flushPostHogLogs: mocks.flushPostHogLogs,
}))
vi.mock('@/server/trpc', () => ({ createTRPCContext: vi.fn() }))
vi.mock('@/server/routers/_app', () => ({ appRouter: {} }))

import { GET, POST } from '../route'

const request = (method: string) => ({ method }) as NextRequest

beforeEach(() => {
  vi.clearAllMocks()
})

describe('tRPC route', () => {
  it('returns the tRPC response unchanged', async () => {
    const response = new Response('ok', { status: 200 })
    mocks.fetchRequestHandler.mockResolvedValue(response)
    await expect(GET(request('GET'))).resolves.toBe(response)
    expect(mocks.fetchRequestHandler).toHaveBeenCalledWith(expect.objectContaining({ endpoint: '/api/trpc' }))
  })

  it('logs the method and status to PostHog, and flushes after the response', async () => {
    mocks.fetchRequestHandler.mockResolvedValue(new Response(null, { status: 401 }))
    await POST(request('POST'))
    expect(mocks.logTrpcRequestCompleted).toHaveBeenCalledWith('POST', 401)
    expect(mocks.after).toHaveBeenCalledWith(mocks.flushPostHogLogs)
    expect(mocks.flushPostHogLogs).not.toHaveBeenCalled()
  })
})
