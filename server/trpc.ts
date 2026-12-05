import { initTRPC, TRPCError } from '@trpc/server'
import { type NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'

export interface TRPCContext {
  req: NextRequest
  /** Clerk user id of the caller, or null when signed out */
  userId: string | null
}

export async function createTRPCContext({ req }: { req: NextRequest }): Promise<TRPCContext> {
  const { userId } = await auth()
  return { req, userId }
}

const t = initTRPC.context<TRPCContext>().create()

export const router = t.router
export const createCallerFactory = t.createCallerFactory
export const publicProcedure = t.procedure
export const protectedProcedure = t.procedure.use(async ({ ctx, next }) => {
  if (!ctx.userId) {
    throw new TRPCError({ code: 'UNAUTHORIZED' })
  }
  return next({ ctx: { ...ctx, userId: ctx.userId } })
})
