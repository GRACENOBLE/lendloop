import { ConvexError } from 'convex/values'
import type { Doc, Id } from '../_generated/dataModel'
import type { QueryCtx } from '../_generated/server'

export type Availability = 'available' | 'on_loan'

/** Longest loan a borrower can request, counting both the start and end day. */
export const MAX_LOAN_DAYS = 30

const DAY_MS = 86_400_000
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

/** A tool is on loan while it has an approved loan; otherwise it is available. */
export async function toolAvailability(ctx: QueryCtx, toolId: Id<'tools'>): Promise<Availability> {
  const active = await ctx.db
    .query('loans')
    .withIndex('by_tool_and_status', (q) => q.eq('toolId', toolId).eq('status', 'approved'))
    .first()
  return active ? 'on_loan' : 'available'
}

/** Serving URL for a tool's photo, or null when it has none. */
export async function toolImageUrl(ctx: QueryCtx, tool: Doc<'tools'>): Promise<string | null> {
  return tool.imageId ? await ctx.storage.getUrl(tool.imageId) : null
}

/** Display name for a user id; tolerates users who have deleted their account. */
export async function userName(ctx: QueryCtx, userId: Id<'users'>): Promise<string> {
  return (await ctx.db.get('users', userId))?.name ?? 'Former neighbor'
}

/** Whether an admin marked this user a Trusted Lender; false for unmarked or deleted users. */
export async function isTrustedLender(ctx: QueryCtx, userId: Id<'users'>): Promise<boolean> {
  return (await ctx.db.get('users', userId))?.trustedLender === true
}

function invalid(message: string): never {
  throw new ConvexError({ code: 'invalid_argument', message })
}

/** Milliseconds since the epoch (UTC midnight) for a real `YYYY-MM-DD` date, or null. */
export function parseIsoDate(value: string): number | null {
  const match = ISO_DATE.exec(value)
  if (!match) return null
  const [, y, m, d] = match.map(Number)
  const ms = Date.UTC(y, m - 1, d)
  // Date.UTC rolls over impossible dates (2027-02-30 → March 2); reject those.
  return new Date(ms).toISOString().slice(0, 10) === value ? ms : null
}

/**
 * Checks a requested loan period. Both dates are `YYYY-MM-DD`; the period spans at most
 * MAX_LOAN_DAYS days inclusive and starts no earlier than yesterday in UTC, so a borrower
 * whose local date is behind UTC can still ask for "today".
 */
export function validateLoanDates(startDate: string, endDate: string, now: number): void {
  const start = parseIsoDate(startDate)
  if (start === null) invalid('startDate must be a real date in YYYY-MM-DD format')
  const end = parseIsoDate(endDate)
  if (end === null) invalid('endDate must be a real date in YYYY-MM-DD format')
  if (end < start) invalid('endDate must not be before startDate')
  if ((end - start) / DAY_MS + 1 > MAX_LOAN_DAYS) {
    invalid(`a loan can last at most ${MAX_LOAN_DAYS} days`)
  }
  const todayUtc = Math.floor(now / DAY_MS) * DAY_MS
  if (start < todayUtc - DAY_MS) invalid('startDate must not be in the past')
}
