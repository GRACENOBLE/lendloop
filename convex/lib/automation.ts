import { ConvexError, type Infer } from 'convex/values'
import { internal } from '../_generated/api'
import type { Doc, Id } from '../_generated/dataModel'
import type { MutationCtx, QueryCtx } from '../_generated/server'
import type { LoanEvent } from '../automation'
import type { LoanAutomation, LoanStatus } from '../loans'
import type { automationKind } from '../schema'
import { userName } from './lending'

type AutomationKind = Infer<typeof automationKind>

/**
 * Idempotency key of an `automationActivity` row: `<kind>:<loanId>:<ref>`, where ref is the
 * loan status a notification announced or the UTC date (YYYY-MM-DD) of a reminder.
 */
export function activityKey(kind: AutomationKind, loanId: Id<'loans'>, ref: string): string {
  return `${kind}:${loanId}:${ref}`
}

/** `YYYY-MM-DD` for a moment, in UTC. */
export function utcDate(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10)
}

/** The data of a ConvexError thrown with `{ code, message }`, or null for any other error. */
export function convexErrorData(error: unknown): { code: string; message: string } | null {
  if (!(error instanceof ConvexError)) return null
  const data: unknown = error.data
  if (typeof data !== 'object' || data === null || !('code' in data) || typeof data.code !== 'string') return null
  const message = 'message' in data && typeof data.message === 'string' ? data.message : data.code
  return { code: data.code, message }
}

/**
 * The event n8n receives when a loan reaches `status`. A new request ('pending') goes to the
 * owner; every later status goes to the borrower. Only what the message needs: names, the
 * recipient's email (null when none is on file), the tool and the dates.
 */
export async function loanEvent(
  ctx: QueryCtx,
  loan: Doc<'loans'>,
  status: LoanStatus,
  toolName: string,
): Promise<LoanEvent> {
  const toOwner = status === 'pending'
  const recipientId = toOwner ? loan.ownerId : loan.borrowerId
  const counterpartId = toOwner ? loan.borrowerId : loan.ownerId
  return {
    eventId: `${loan._id}:${status}`,
    loanId: loan._id,
    status,
    recipient: {
      role: toOwner ? 'owner' : 'borrower',
      name: await userName(ctx, recipientId),
      email: (await ctx.db.get('users', recipientId))?.email ?? null,
    },
    counterpartName: await userName(ctx, counterpartId),
    toolName,
    startDate: loan.startDate,
    endDate: loan.endDate,
  }
}

/**
 * Schedules delivery of the loan event for `status` to n8n, right after this mutation commits
 * (nothing is scheduled if it throws). The event is snapshotted now on purpose: `tools.remove`
 * deletes the tool in the same mutation that declines its requests, and the decline must
 * still name the tool.
 */
export async function scheduleLoanEvent(
  ctx: MutationCtx,
  loan: Doc<'loans'>,
  status: LoanStatus,
  toolName: string,
): Promise<void> {
  const event = await loanEvent(ctx, loan, status, toolName)
  await ctx.scheduler.runAfter(0, internal.automation.deliverLoanEvent, { event, attempt: 1 })
}

/** The newest automation activity on a loan, or null when n8n hasn't acted on it yet. */
export async function latestAutomation(ctx: QueryCtx, loanId: Id<'loans'>): Promise<LoanAutomation | null> {
  const row = await ctx.db
    .query('automationActivity')
    .withIndex('by_loan_and_at', (q) => q.eq('loanId', loanId))
    .order('desc')
    .first()
  if (!row) return null
  return {
    kind: row.kind,
    status: row.status,
    at: row.at,
    // Only the new-request notification goes to the owner; the rest go to the borrower.
    recipient: row.kind === 'request_notification' && row.ref === 'pending' ? 'owner' : 'borrower',
  }
}
