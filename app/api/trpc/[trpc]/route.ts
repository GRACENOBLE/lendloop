import { fetchRequestHandler } from '@trpc/server/adapters/fetch'
import { type NextRequest, after } from 'next/server'
import { flushPostHogLogs, logTrpcRequestCompleted } from '@/lib/posthog-logs'
import { createTRPCContext } from '@/server/trpc'
import { appRouter } from '@/server/routers/_app'

const handler = async (req: NextRequest) => {
  const response = await fetchRequestHandler({
    endpoint: '/api/trpc',
    req,
    router: appRouter,
    createContext: () => createTRPCContext({ req }),
  })

  logTrpcRequestCompleted(req.method, response.status)
  after(flushPostHogLogs)

  return response
}

export { handler as GET, handler as POST }
