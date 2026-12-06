/**
 * HTTP routes for the n8n workflows only; nothing in the app calls them. Every request
 * must be signed with N8N_API_SECRET as described in `lib/signature.ts` (timestamp and
 * HMAC headers over the raw body, empty for GET). Unsigned, mis-signed or stale requests
 * get 401 and no data; if the secret isn't set, every request gets 500 (fail closed).
 *
 * - `GET /automation/overdue-loans[?cursor=…]` → `{ date, loans, nextCursor }`: one page of the
 *   approved loans past their end date that weren't reminded on `date` (`automation.overdueLoans`).
 *   The first page uses today's UTC date. While `nextCursor` isn't null, request it as `?cursor=`
 *   for the next page; the cursor carries the first page's date, so a walk that crosses midnight
 *   UTC stays on one day. The cursor isn't part of the signature (GET signs an empty body); it
 *   only picks a page of data the signed request may read, and must be from today or yesterday.
 * - `POST /automation/activity` with `{ loanId, kind, ref, status, detail? }` → `{ outcome }`:
 *   records what a workflow did for a loan (`automation.recordActivity`). Idempotent.
 */
import { httpRouter } from 'convex/server'
import type { Infer } from 'convex/values'
import { internal } from './_generated/api'
import { httpAction } from './_generated/server'
import { convexErrorData, utcDate } from './lib/automation'
import { parseIsoDate } from './lib/lending'
import { SIGNATURE_HEADER, TIMESTAMP_HEADER, verifySignature } from './lib/signature'
import { automationKind, automationStatus } from './schema'

const KINDS = automationKind.members.map((member) => member.value)
const STATUSES = automationStatus.members.map((member) => member.value)

function json(status: number, data: unknown): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })
}

/** A 401/500 response when the request isn't properly signed, or null when it is. */
async function authenticate(request: Request, body: string): Promise<Response | null> {
  const secret = process.env.N8N_API_SECRET
  if (!secret) {
    console.error('N8N_API_SECRET is not set; rejecting automation request')
    return json(500, { error: 'automation is not configured' })
  }
  const valid = await verifySignature(
    secret,
    {
      timestamp: request.headers.get(TIMESTAMP_HEADER),
      signature: request.headers.get(SIGNATURE_HEADER),
      body,
    },
    Date.now(),
  )
  return valid ? null : json(401, { error: 'invalid signature' })
}

function isOneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (values as readonly string[]).includes(value)
}

interface ActivityArgs {
  loanId: string
  kind: Infer<typeof automationKind>
  ref: string
  status: Infer<typeof automationStatus>
  detail?: string
}

/** The write-back's fields, and only those, or an error message. The mutation checks the loan id. */
function parseActivity(payload: unknown): ActivityArgs | string {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) return 'body must be a JSON object'
  const { loanId, kind, ref, status, detail } = payload as Record<string, unknown>
  if (typeof loanId !== 'string') return 'loanId must be a string'
  if (!isOneOf(KINDS, kind)) return `kind must be one of: ${KINDS.join(', ')}`
  if (typeof ref !== 'string') return 'ref must be a string'
  if (!isOneOf(STATUSES, status)) return `status must be one of: ${STATUSES.join(', ')}`
  if (detail !== undefined && typeof detail !== 'string') return 'detail must be a string'
  return {
    loanId,
    kind,
    ref,
    status,
    ...(detail !== undefined ? { detail } : {}),
  }
}

const DAY_MS = 86_400_000

/** `nextCursor` for the client: the walk's date, a dot, then Convex's pagination cursor. */
function pageCursor(date: string, cursor: string): string {
  return `${date}.${cursor}`
}

/**
 * The date and Convex cursor inside a `pageCursor`, or null when it is malformed or its date
 * is neither today nor yesterday (UTC), since a walk takes minutes, not days.
 */
function parsePageCursor(value: string, nowMs: number): { date: string; cursor: string } | null {
  const dot = value.indexOf('.')
  if (dot === -1) return null
  const date = value.slice(0, dot)
  const cursor = value.slice(dot + 1)
  if (!cursor || parseIsoDate(date) === null) return null
  if (date !== utcDate(nowMs) && date !== utcDate(nowMs - DAY_MS)) return null
  return { date, cursor }
}

const http = httpRouter()

http.route({
  path: '/automation/overdue-loans',
  method: 'GET',
  handler: httpAction(async (ctx, request) => {
    const denied = await authenticate(request, await request.text())
    if (denied) return denied
    const now = Date.now()
    const param = new URL(request.url).searchParams.get('cursor')
    const start = param === null ? { date: utcDate(now), cursor: null } : parsePageCursor(param, now)
    if (!start) return json(400, { error: 'cursor is malformed or expired; start again without one' })

    const page = await ctx.runQuery(internal.automation.overdueLoans, { today: start.date, cursor: start.cursor })
    const nextCursor = page.cursor === null ? null : pageCursor(start.date, page.cursor)
    return json(200, { date: start.date, loans: page.loans, nextCursor })
  }),
})

http.route({
  path: '/automation/activity',
  method: 'POST',
  handler: httpAction(async (ctx, request) => {
    const body = await request.text()
    const denied = await authenticate(request, body)
    if (denied) return denied

    let payload: unknown
    try {
      payload = JSON.parse(body)
    } catch (error) {
      if (error instanceof SyntaxError) return json(400, { error: 'body must be valid JSON' })
      throw error
    }
    const args = parseActivity(payload)
    if (typeof args === 'string') return json(400, { error: args })

    try {
      const outcome = await ctx.runMutation(internal.automation.recordActivity, args)
      return json(200, { outcome })
    } catch (error) {
      const known = convexErrorData(error)
      if (known?.code === 'not_found') return json(404, { error: known.message })
      if (known?.code === 'invalid_argument') return json(400, { error: known.message })
      throw error
    }
  }),
})

export default http
