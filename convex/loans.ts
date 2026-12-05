import { ConvexError, v, type Infer } from 'convex/values'
import type { Doc, Id } from './_generated/dataModel'
import { mutation, query, type MutationCtx } from './_generated/server'
import { getCurrentUser, requireAdmin, upsertCurrentUser } from './lib/auth'
import { toolAvailability, toolImageUrl, userName, validateLoanDates } from './lib/lending'
import { loanStatus, type toolCategory } from './schema'

export type LoanStatus = Infer<typeof loanStatus>

/** A request the caller made, as a borrower. */
export interface MyRequest {
  _id: Id<'loans'>
  status: LoanStatus
  startDate: string
  endDate: string
  toolId: Id<'tools'>
  toolName: string
  toolCategory: Infer<typeof toolCategory>
  imageUrl: string | null
  ownerName: string
}

/** A request on one of the caller's tools, as the owner. */
export interface IncomingRequest {
  _id: Id<'loans'>
  status: LoanStatus
  startDate: string
  endDate: string
  toolId: Id<'tools'>
  toolName: string
  borrowerName: string
}

/** Any loan, for the admins' All loans page. */
export interface AdminLoan {
  _id: Id<'loans'>
  _creationTime: number
  status: LoanStatus
  startDate: string
  endDate: string
  toolId: Id<'tools'>
  /** null once the tool has been removed. */
  toolName: string | null
  ownerName: string
  borrowerName: string
}

// loans.all returns at most this many loans.
const ALL_LOANS_LIMIT = 200

function fail(code: 'not_found' | 'forbidden' | 'conflict', message: string): never {
  throw new ConvexError({ code, message })
}

/** Asks the tool's owner to borrow it for `startDate`–`endDate` (inclusive, `YYYY-MM-DD`). */
export const request = mutation({
  args: { toolId: v.id('tools'), startDate: v.string(), endDate: v.string() },
  handler: async (ctx, { toolId, startDate, endDate }): Promise<Id<'loans'>> => {
    const borrowerId = await upsertCurrentUser(ctx)
    const tool = await ctx.db.get('tools', toolId)
    if (!tool) fail('not_found', 'tool not found')
    if (tool.ownerId === borrowerId) fail('forbidden', 'you cannot borrow your own tool')
    validateLoanDates(startDate, endDate, Date.now())

    const pending = await ctx.db
      .query('loans')
      .withIndex('by_tool_and_status', (q) => q.eq('toolId', toolId).eq('status', 'pending'))
      .collect()
    if (pending.some((loan) => loan.borrowerId === borrowerId)) {
      fail('conflict', 'you already have a pending request for this tool')
    }

    return ctx.db.insert('loans', {
      toolId,
      ownerId: tool.ownerId,
      borrowerId,
      startDate,
      endDate,
      status: 'pending',
    })
  },
})

/** Loads a loan the caller owns in the expected status, or throws. */
async function ownedLoan(
  ctx: MutationCtx,
  loanId: Id<'loans'>,
  expected: LoanStatus,
): Promise<Doc<'loans'>> {
  const callerId = await upsertCurrentUser(ctx)
  const loan = await ctx.db.get('loans', loanId)
  if (!loan) fail('not_found', 'request not found')
  if (loan.ownerId !== callerId) fail('forbidden', 'only the tool owner can do this')
  if (loan.status !== expected) fail('conflict', `request is ${loan.status}, not ${expected}`)
  return loan
}

/** Owner approves a pending request; the tool is then on loan. */
export const approve = mutation({
  args: { loanId: v.id('loans') },
  handler: async (ctx, { loanId }): Promise<null> => {
    const loan = await ownedLoan(ctx, loanId, 'pending')
    if ((await toolAvailability(ctx, loan.toolId)) === 'on_loan') {
      fail('conflict', 'this tool is already on loan')
    }
    await ctx.db.patch('loans', loanId, { status: 'approved', decidedAt: Date.now() })
    return null
  },
})

/** Owner declines a pending request. */
export const decline = mutation({
  args: { loanId: v.id('loans') },
  handler: async (ctx, { loanId }): Promise<null> => {
    await ownedLoan(ctx, loanId, 'pending')
    await ctx.db.patch('loans', loanId, { status: 'declined', decidedAt: Date.now() })
    return null
  },
})

/** Owner confirms an approved loan came back; the tool is available again. */
export const markReturned = mutation({
  args: { loanId: v.id('loans') },
  handler: async (ctx, { loanId }): Promise<null> => {
    await ownedLoan(ctx, loanId, 'approved')
    await ctx.db.patch('loans', loanId, { status: 'returned', returnedAt: Date.now() })
    return null
  },
})

/** The borrower withdraws their own request while it is still pending. It is deleted. */
export const cancel = mutation({
  args: { loanId: v.id('loans') },
  handler: async (ctx, { loanId }): Promise<null> => {
    const callerId = await upsertCurrentUser(ctx)
    const loan = await ctx.db.get('loans', loanId)
    if (!loan) fail('not_found', 'request not found')
    if (loan.borrowerId !== callerId) fail('forbidden', 'only the borrower can withdraw this request')
    if (loan.status !== 'pending') fail('conflict', `request is ${loan.status}, not pending`)
    await ctx.db.delete('loans', loanId)
    return null
  },
})

/**
 * Admin only: every loan and request, newest first, or only those in `status`. At most
 * ALL_LOANS_LIMIT. Loans whose tool was removed stay, with `toolName: null`.
 */
export const all = query({
  args: { status: v.optional(loanStatus) },
  handler: async (ctx, { status }): Promise<AdminLoan[]> => {
    await requireAdmin(ctx)
    const q = status
      ? ctx.db.query('loans').withIndex('by_status', (q) => q.eq('status', status))
      : ctx.db.query('loans')
    const loans = await q.order('desc').take(ALL_LOANS_LIMIT)
    return Promise.all(
      loans.map(async (loan) => ({
        _id: loan._id,
        _creationTime: loan._creationTime,
        status: loan.status,
        startDate: loan.startDate,
        endDate: loan.endDate,
        toolId: loan.toolId,
        toolName: (await ctx.db.get('tools', loan.toolId))?.name ?? null,
        ownerName: await userName(ctx, loan.ownerId),
        borrowerName: await userName(ctx, loan.borrowerId),
      })),
    )
  },
})

/** The caller's requests as a borrower, newest first. Requests for deleted tools are skipped. */
export const myRequests = query({
  args: {},
  handler: async (ctx): Promise<MyRequest[]> => {
    const me = await getCurrentUser(ctx)
    if (!me) return []
    const loans = await ctx.db
      .query('loans')
      .withIndex('by_borrower', (q) => q.eq('borrowerId', me._id))
      .order('desc')
      .collect()
    const rows = await Promise.all(
      loans.map(async (loan): Promise<MyRequest | null> => {
        const tool = await ctx.db.get('tools', loan.toolId)
        if (!tool) return null
        return {
          _id: loan._id,
          status: loan.status,
          startDate: loan.startDate,
          endDate: loan.endDate,
          toolId: tool._id,
          toolName: tool.name,
          toolCategory: tool.category,
          imageUrl: await toolImageUrl(ctx, tool),
          ownerName: await userName(ctx, loan.ownerId),
        }
      }),
    )
    return rows.filter((row) => row !== null)
  },
})

/** Requests on the caller's tools, newest first. Requests for deleted tools are skipped. */
export const incoming = query({
  args: {},
  handler: async (ctx): Promise<IncomingRequest[]> => {
    const me = await getCurrentUser(ctx)
    if (!me) return []
    const loans = await ctx.db
      .query('loans')
      .withIndex('by_owner', (q) => q.eq('ownerId', me._id))
      .order('desc')
      .collect()
    const rows = await Promise.all(
      loans.map(async (loan): Promise<IncomingRequest | null> => {
        const tool = await ctx.db.get('tools', loan.toolId)
        if (!tool) return null
        return {
          _id: loan._id,
          status: loan.status,
          startDate: loan.startDate,
          endDate: loan.endDate,
          toolId: tool._id,
          toolName: tool.name,
          borrowerName: await userName(ctx, loan.borrowerId),
        }
      }),
    )
    return rows.filter((row) => row !== null)
  },
})
