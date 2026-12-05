import { protectedProcedure, router } from '../trpc'

export const authRouter = router({
  session: protectedProcedure.query(({ ctx }) => ({
    authenticated: true as const,
    userId: ctx.userId,
  })),
})
