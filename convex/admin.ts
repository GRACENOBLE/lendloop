import { paginationOptsValidator, type PaginationResult } from 'convex/server'
import { ConvexError, v } from 'convex/values'
import type { Id } from './_generated/dataModel'
import { internalMutation, mutation, query } from './_generated/server'
import { requireAdmin } from './lib/auth'
import { isTrustedLender, userName } from './lib/lending'
import { userRole } from './schema'
import type { LoanStatus } from './loans'

/** One loan (or request) as the admin overview shows it. */
export interface AdminLoan {
  _id: Id<'loans'>
  status: LoanStatus
  startDate: string
  endDate: string
  _creationTime: number
  toolId: Id<'tools'>
  /** Null when the tool has since been removed. */
  toolName: string | null
  ownerId: Id<'users'>
  ownerName: string
  ownerTrusted: boolean
  borrowerId: Id<'users'>
  borrowerName: string
}

/** Every loan and request, newest first, one page at a time. Admin only. */
export const allLoans = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }): Promise<PaginationResult<AdminLoan>> => {
    await requireAdmin(ctx)
    const result = await ctx.db.query('loans').order('desc').paginate(paginationOpts)
    const page = await Promise.all(
      result.page.map(
        async (loan): Promise<AdminLoan> => ({
          _id: loan._id,
          status: loan.status,
          startDate: loan.startDate,
          endDate: loan.endDate,
          _creationTime: loan._creationTime,
          toolId: loan.toolId,
          toolName: (await ctx.db.get('tools', loan.toolId))?.name ?? null,
          ownerId: loan.ownerId,
          ownerName: await userName(ctx, loan.ownerId),
          ownerTrusted: await isTrustedLender(ctx, loan.ownerId),
          borrowerId: loan.borrowerId,
          borrowerName: await userName(ctx, loan.borrowerId),
        }),
      ),
    )
    return { ...result, page }
  },
})

/** Marks a user a Trusted Lender, or clears the mark. Admin only. */
export const setTrustedLender = mutation({
  args: { userId: v.id('users'), trusted: v.boolean() },
  handler: async (ctx, { userId, trusted }): Promise<null> => {
    await requireAdmin(ctx)
    if (!(await ctx.db.get('users', userId))) {
      throw new ConvexError({ code: 'not_found', message: 'user not found' })
    }
    await ctx.db.patch('users', userId, { trustedLender: trusted })
    return null
  },
})

/**
 * Sets a user's role by Clerk user id. Internal: not callable from clients. Bootstrap the
 * first admin from the CLI once they have signed in:
 * `npx convex run admin:setRole '{"clerkUserId":"user_…","role":"admin"}'`
 */
export const setRole = internalMutation({
  args: { clerkUserId: v.string(), role: userRole },
  handler: async (ctx, { clerkUserId, role }): Promise<null> => {
    const user = await ctx.db
      .query('users')
      .withIndex('by_clerk_user_id', (q) => q.eq('clerkUserId', clerkUserId))
      .unique()
    if (!user) throw new ConvexError({ code: 'not_found', message: 'user not found' })
    await ctx.db.patch('users', user._id, { role })
    return null
  },
})
