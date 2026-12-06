import { ConvexError, v, type Infer } from 'convex/values'
import { internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import { internalAction, internalMutation, internalQuery, type ActionCtx } from './_generated/server'
import { activityKey, convexErrorData } from './lib/automation'
import { parseIsoDate, userName } from './lib/lending'
import { SIGNATURE_HEADER, TIMESTAMP_HEADER, signPayload } from './lib/signature'
import { automationKind, automationStatus, loanStatus } from './schema'

/** Tries per loan event before it is recorded as a failed notification. */
export const MAX_DELIVERY_ATTEMPTS = 5
const DELIVERY_TIMEOUT_MS = 10_000
const DETAIL_MAX = 500
/**
 * Overdue loans read per page of `overdueLoans`, before filtering. The workflow follows
 * `nextCursor` until it is null, so every overdue loan is reached however many there are.
 */
export const OVERDUE_PAGE_SIZE = 100
const DAY_MS = 86_400_000

/** What n8n receives when a loan changes status. Signed per `lib/signature.ts`. */
export const loanEvent = v.object({
  /** `<loanId>:<status>`: n8n can drop a duplicate delivery of the same event. */
  eventId: v.string(),
  loanId: v.id('loans'),
  status: loanStatus,
  recipient: v.object({
    role: v.union(v.literal('owner'), v.literal('borrower')),
    name: v.string(),
    email: v.union(v.string(), v.null()),
  }),
  counterpartName: v.string(),
  toolName: v.string(),
  startDate: v.string(),
  endDate: v.string(),
})

export type LoanEvent = Infer<typeof loanEvent>

/** An approved loan past its end date, as the daily reminder workflow sees it. */
export interface OverdueLoan {
  loanId: Id<'loans'>
  borrowerName: string
  borrowerEmail: string | null
  ownerName: string
  toolName: string
  endDate: string
  daysOverdue: number
}

/** One page of overdue loans; `cursor` continues the walk, null after the last page. */
export interface OverdueLoansPage {
  loans: OverdueLoan[]
  cursor: string | null
}

/** Wait before attempt `attempt + 1`: 30 s, 2 min, 8 min, 32 min. */
export function retryDelayMs(attempt: number): number {
  return 30_000 * 4 ** (attempt - 1)
}

const LOAN_STATUSES: readonly string[] = loanStatus.members.map((member) => member.value)

function invalid(message: string): never {
  throw new ConvexError({ code: 'invalid_argument', message })
}

/** POSTs the event to n8n; returns null on success or why it failed. */
async function post(url: string, secret: string, event: LoanEvent): Promise<string | null> {
  const body = JSON.stringify(event)
  const timestamp = Math.floor(Date.now() / 1000)
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        [TIMESTAMP_HEADER]: String(timestamp),
        [SIGNATURE_HEADER]: await signPayload(secret, timestamp, body),
      },
      body,
      signal: AbortSignal.timeout(DELIVERY_TIMEOUT_MS),
    })
    return res.ok ? null : `HTTP ${res.status}`
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

/**
 * Sends a loan event to the n8n webhook (N8N_LOAN_EVENTS_URL), signed with
 * N8N_WEBHOOK_SECRET. A failed attempt is retried with exponential backoff
 * (`retryDelayMs`); after MAX_DELIVERY_ATTEMPTS the loan gets a failed
 * `request_notification` activity, so both sides can see nobody was told. When n8n is not
 * configured, records that failure at once and logs an error. Scheduled by the loan mutations.
 */
export const deliverLoanEvent = internalAction({
  args: { event: loanEvent, attempt: v.number() },
  handler: async (ctx, { event, attempt }): Promise<null> => {
    const url = process.env.N8N_LOAN_EVENTS_URL
    const secret = process.env.N8N_WEBHOOK_SECRET
    // Not configured: retrying can't help, so record the failure now. Loud on purpose: on a
    // deployment that should notify, a missing or misspelled variable must not look like
    // "n8n hasn't run yet".
    const failure = url && secret ? await post(url, secret, event) : 'n8n is not configured'
    if (failure === null) return null
    if (!url || !secret) {
      console.error(`loan event ${event.eventId} not sent: set N8N_LOAN_EVENTS_URL and N8N_WEBHOOK_SECRET`)
      return recordFailure(ctx, event, 'n8n is not configured (N8N_LOAN_EVENTS_URL, N8N_WEBHOOK_SECRET)')
    }

    if (attempt < MAX_DELIVERY_ATTEMPTS) {
      const delay = retryDelayMs(attempt)
      console.warn(`loan event ${event.eventId} attempt ${attempt} failed (${failure}); retrying in ${delay} ms`)
      await ctx.scheduler.runAfter(delay, internal.automation.deliverLoanEvent, { event, attempt: attempt + 1 })
      return null
    }

    console.error(`loan event ${event.eventId} undeliverable:`, failure)
    return recordFailure(ctx, event, `n8n webhook unreachable after ${MAX_DELIVERY_ATTEMPTS} attempts: ${failure}`)
  },
})

/** Records that nobody was told about `event`, so both sides of the loan can see it. */
async function recordFailure(ctx: ActionCtx, event: LoanEvent, detail: string): Promise<null> {
  try {
    await ctx.runMutation(internal.automation.recordActivity, {
      loanId: event.loanId,
      kind: 'request_notification',
      ref: event.status,
      status: 'failed',
      detail,
    })
  } catch (error) {
    // The loan was deleted meanwhile: there is nobody left to show the failure to.
    if (convexErrorData(error)?.code === 'not_found') return null
    throw error
  }
  return null
}

/**
 * Records what an automation did for a loan: a notification (ref = the loan status it
 * announced) or an overdue reminder (ref = its UTC date). Idempotent per `activityKey`: a
 * retried write-back changes nothing, a failure can later become `sent`, and `sent` is
 * final. Called by n8n through `POST /automation/activity` and by `deliverLoanEvent`.
 */
export const recordActivity = internalMutation({
  args: {
    // A string, not v.id: the HTTP route passes n8n's value through, and a malformed id must
    // come back as invalid_argument (400), not as an argument validation error.
    loanId: v.string(),
    kind: automationKind,
    ref: v.string(),
    status: automationStatus,
    detail: v.optional(v.string()),
  },
  handler: async (
    ctx,
    { loanId: rawLoanId, kind, ref, status, detail },
  ): Promise<'created' | 'updated' | 'unchanged'> => {
    if (kind === 'overdue_reminder' && parseIsoDate(ref) === null) {
      invalid('ref must be the reminder date in YYYY-MM-DD format')
    }
    if (kind === 'request_notification' && !LOAN_STATUSES.includes(ref)) {
      invalid(`ref must be a loan status: ${LOAN_STATUSES.join(', ')}`)
    }
    const id = ctx.db.normalizeId('loans', rawLoanId)
    if (id === null) invalid('loanId is not a loan id')
    if (!(await ctx.db.get('loans', id))) {
      throw new ConvexError({ code: 'not_found', message: 'loan not found' })
    }
    const loanId: Id<'loans'> = id

    const trimmedDetail = detail?.slice(0, DETAIL_MAX)
    const key = activityKey(kind, loanId, ref)
    const existing = await ctx.db
      .query('automationActivity')
      .withIndex('by_key', (q) => q.eq('key', key))
      .unique()
    if (!existing) {
      await ctx.db.insert('automationActivity', {
        loanId,
        kind,
        key,
        ref,
        status,
        ...(trimmedDetail !== undefined ? { detail: trimmedDetail } : {}),
        at: Date.now(),
      })
      return 'created'
    }
    if (existing.status === 'failed' && status === 'sent') {
      // A sent row carries no failure reason: patching detail to undefined clears the old one.
      await ctx.db.patch('automationActivity', existing._id, { status, detail: undefined, at: Date.now() })
      return 'updated'
    }
    return 'unchanged'
  },
})

/**
 * One page of the approved loans whose end date is before `today` (UTC, YYYY-MM-DD), the
 * longest overdue first, for the daily reminder workflow. Pass `cursor: null` for the first
 * page, then each page's `cursor` until it is null. Leaves out loans already reminded
 * `today`, so a re-run doesn't remind twice, and loans whose tool was deleted; a page can
 * therefore be empty while later pages are not. Reads `pageSize` (default
 * OVERDUE_PAGE_SIZE) loans per page.
 */
export const overdueLoans = internalQuery({
  args: { today: v.string(), cursor: v.union(v.string(), v.null()), pageSize: v.optional(v.number()) },
  handler: async (ctx, { today, cursor, pageSize = OVERDUE_PAGE_SIZE }): Promise<OverdueLoansPage> => {
    const todayMs = parseIsoDate(today)
    if (todayMs === null) invalid('today must be a real date in YYYY-MM-DD format')

    const page = await ctx.db
      .query('loans')
      .withIndex('by_status_and_end_date', (q) => q.eq('status', 'approved').lt('endDate', today))
      .paginate({ cursor, numItems: pageSize })

    const rows: OverdueLoan[] = []
    for (const loan of page.page) {
      const endMs = parseIsoDate(loan.endDate)
      const tool = await ctx.db.get('tools', loan.toolId)
      if (endMs === null || !tool) continue
      const reminded = await ctx.db
        .query('automationActivity')
        .withIndex('by_key', (q) => q.eq('key', activityKey('overdue_reminder', loan._id, today)))
        .unique()
      if (reminded?.status === 'sent') continue
      rows.push({
        loanId: loan._id,
        borrowerName: await userName(ctx, loan.borrowerId),
        borrowerEmail: (await ctx.db.get('users', loan.borrowerId))?.email ?? null,
        ownerName: await userName(ctx, loan.ownerId),
        toolName: tool.name,
        endDate: loan.endDate,
        daysOverdue: Math.round((todayMs - endMs) / DAY_MS),
      })
    }
    return { loans: rows, cursor: page.isDone ? null : page.continueCursor }
  },
})
