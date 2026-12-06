/**
 * HTTP routes for the n8n workflows only; nothing in the app calls them. Every request
 * must be signed with N8N_API_SECRET as described in `lib/signature.ts` (timestamp and
 * HMAC headers over the raw body, empty for GET). Unsigned, mis-signed or stale requests
 * get 401 and no data; if the secret isn't set, every request gets 500 (fail closed).
 *
 * - `GET /automation/overdue-loans` → `{ date, loans }`: today's UTC date and the approved
 *   loans past their end date that weren't reminded today (`automation.overdueLoans`).
 * - `POST /automation/activity` with `{ loanId, kind, ref, status, detail? }` → `{ outcome }`:
 *   records what a workflow did for a loan (`automation.recordActivity`). Idempotent.
 */
import { httpRouter } from 'convex/server'
import type { Infer } from 'convex/values'
import { internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import { httpAction } from './_generated/server'
import { convexErrorData, utcDate } from './lib/automation'
import { SIGNATURE_HEADER, TIMESTAMP_HEADER, verifySignature } from './lib/signature'
import { automationKind, automationStatus } from './schema'

const KINDS = automationKind.members.map((member) => member.value)
const STATUSES = automationStatus.members.map((member) => member.value)

// Messages of Convex argument validation errors: the deployment's, and convex-test's.
const ARGUMENT_VALIDATION_ERROR = /ArgumentValidationError|Value does not match validator|Validator error/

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
  loanId: Id<'loans'>
  kind: Infer<typeof automationKind>
  ref: string
  status: Infer<typeof automationStatus>
  detail?: string
}

/** The write-back's fields, and only those, or an error message. The loan id's format is checked by the mutation. */
function parseActivity(payload: unknown): ActivityArgs | string {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) return 'body must be a JSON object'
  const { loanId, kind, ref, status, detail } = payload as Record<string, unknown>
  if (typeof loanId !== 'string') return 'loanId must be a string'
  if (!isOneOf(KINDS, kind)) return `kind must be one of: ${KINDS.join(', ')}`
  if (typeof ref !== 'string') return 'ref must be a string'
  if (!isOneOf(STATUSES, status)) return `status must be one of: ${STATUSES.join(', ')}`
  if (detail !== undefined && typeof detail !== 'string') return 'detail must be a string'
  return {
    loanId: loanId as Id<'loans'>,
    kind,
    ref,
    status,
    ...(detail !== undefined ? { detail } : {}),
  }
}

const http = httpRouter()

http.route({
  path: '/automation/overdue-loans',
  method: 'GET',
  handler: httpAction(async (ctx, request) => {
    const denied = await authenticate(request, await request.text())
    if (denied) return denied
    const today = utcDate(Date.now())
    const loans = await ctx.runQuery(internal.automation.overdueLoans, { today })
    return json(200, { date: today, loans })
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
      // A loanId that isn't a loans id fails the mutation's argument validation.
      if (error instanceof Error && ARGUMENT_VALIDATION_ERROR.test(error.message)) {
        return json(400, { error: 'invalid arguments' })
      }
      throw error
    }
  }),
})

export default http
