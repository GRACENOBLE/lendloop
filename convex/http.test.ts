// @vitest-environment edge-runtime
import { convexTest } from 'convex-test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from './_generated/api'
import { OVERDUE_PAGE_SIZE } from './automation'
import type { Id } from './_generated/dataModel'
import { SIGNATURE_HEADER, SIGNATURE_TOLERANCE_SECONDS, TIMESTAMP_HEADER, signPayload } from './lib/signature'
import schema from './schema'
import { modules } from './test.setup'

const NOW = new Date('2027-03-10T09:00:00Z').getTime()
const API_SECRET = 'api-secret'
const TODAY = '2027-03-10'

const alice = { subject: 'user_alice', issuer: 'https://test.clerk.accounts.dev', email: 'alice@example.com', name: 'Alice' }
const bob = { ...alice, subject: 'user_bob', email: 'bob@example.com', name: 'Bob' }

/** Headers n8n sends: the current time and the HMAC of `<time>.<body>` with the API secret. */
async function signedHeaders(body: string, { secret = API_SECRET, at = NOW } = {}) {
  const timestamp = Math.floor(at / 1000)
  return {
    [TIMESTAMP_HEADER]: String(timestamp),
    [SIGNATURE_HEADER]: await signPayload(secret, timestamp, body),
  }
}

/** Alice lent Bob a drill that was due back two days ago. */
async function setup() {
  const t = convexTest(schema, modules)
  const toolId = await t.withIdentity(alice).mutation(api.tools.create, {
    name: 'Cordless drill',
    category: 'power_tools',
    condition: 'good',
    description: 'Two batteries included.',
  })
  await t.withIdentity(bob).mutation(api.users.store, {})
  const loanId: Id<'loans'> = await t.run(async (ctx) => {
    const tool = (await ctx.db.get('tools', toolId))!
    const borrower = (await ctx.db
      .query('users')
      .withIndex('by_clerk_user_id', (q) => q.eq('clerkUserId', 'user_bob'))
      .unique())!
    return ctx.db.insert('loans', {
      toolId,
      ownerId: tool.ownerId,
      borrowerId: borrower._id,
      startDate: '2027-03-01',
      endDate: '2027-03-08',
      status: 'approved',
    })
  })
  return { t, loanId }
}

/** A stored time: convex-test's clock moves a millisecond per transaction, so allow some slack. */
const aboutAt = (ms: number) => expect.closeTo(ms, -3)

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
  vi.stubEnv('N8N_API_SECRET', API_SECRET)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('GET /automation/overdue-loans', () => {
  const path = '/automation/overdue-loans'

  it("returns today's UTC date and the overdue loans to a signed request", async () => {
    const { t, loanId } = await setup()
    const res = await t.fetch(path, { method: 'GET', headers: await signedHeaders('') })
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('application/json')
    expect(await res.json()).toEqual({
      date: TODAY,
      loans: [
        {
          loanId,
          borrowerName: 'Bob',
          borrowerEmail: 'bob@example.com',
          ownerName: 'Alice',
          toolName: 'Cordless drill',
          endDate: '2027-03-08',
          daysOverdue: 2,
        },
      ],
      nextCursor: null,
    })
  })

  /** Adds `count` more overdue loans of the same drill, so the list spans pages. */
  async function addOverdueLoans(t: Awaited<ReturnType<typeof setup>>['t'], loanId: Id<'loans'>, count: number) {
    await t.run(async (ctx) => {
      const { toolId, ownerId, borrowerId, startDate, endDate, status } = (await ctx.db.get('loans', loanId))!
      for (let i = 0; i < count; i++) {
        await ctx.db.insert('loans', { toolId, ownerId, borrowerId, startDate, endDate, status })
      }
    })
  }

  it('pages with nextCursor, keeping the first page date even after midnight UTC', async () => {
    const { t, loanId } = await setup()
    await addOverdueLoans(t, loanId, OVERDUE_PAGE_SIZE)
    const first = await t.fetch(path, { method: 'GET', headers: await signedHeaders('') })
    const page1 = await first.json()
    expect(page1.loans).toHaveLength(OVERDUE_PAGE_SIZE)
    expect(page1.nextCursor).toEqual(expect.stringMatching(/^2027-03-10\./))

    const nextDay = new Date('2027-03-11T00:00:30Z').getTime()
    vi.setSystemTime(nextDay)
    const second = await t.fetch(`${path}?cursor=${encodeURIComponent(page1.nextCursor)}`, {
      method: 'GET',
      headers: await signedHeaders('', { at: nextDay }),
    })
    expect(second.status).toBe(200)
    const page2 = await second.json()
    expect(page2).toMatchObject({ date: TODAY, nextCursor: null })
    expect(page2.loans).toHaveLength(1)
    expect(page2.loans[0].daysOverdue).toBe(2)
  })

  it('rejects a cursor from an older day, or one without a date, with 400', async () => {
    const { t } = await setup()
    for (const cursor of ['2027-03-07.abc', 'abc', '2027-02-30.abc']) {
      const res = await t.fetch(`${path}?cursor=${encodeURIComponent(cursor)}`, {
        method: 'GET',
        headers: await signedHeaders(''),
      })
      expect(res.status).toBe(400)
    }
  })

  it('rejects a request without a signature with 401 and no data', async () => {
    const { t } = await setup()
    const res = await t.fetch(path, { method: 'GET' })
    expect(res.status).toBe(401)
    expect(JSON.stringify(await res.json())).not.toContain('Bob')
  })

  it('rejects a signature made with another secret', async () => {
    const { t } = await setup()
    const res = await t.fetch(path, { method: 'GET', headers: await signedHeaders('', { secret: 'guess' }) })
    expect(res.status).toBe(401)
  })

  it('rejects a replayed request older than the tolerance', async () => {
    const { t } = await setup()
    const at = NOW - (SIGNATURE_TOLERANCE_SECONDS + 1) * 1000
    const res = await t.fetch(path, { method: 'GET', headers: await signedHeaders('', { at }) })
    expect(res.status).toBe(401)
  })

  it('fails closed with 500 when the API secret is not configured', async () => {
    vi.stubEnv('N8N_API_SECRET', '')
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { t } = await setup()
    const res = await t.fetch(path, { method: 'GET', headers: await signedHeaders('', { secret: 'any-secret' }) })
    expect(res.status).toBe(500)
  })
})

describe('POST /automation/activity', () => {
  const path = '/automation/activity'

  async function post(t: Awaited<ReturnType<typeof setup>>['t'], payload: unknown, headers?: Record<string, string>) {
    const body = typeof payload === 'string' ? payload : JSON.stringify(payload)
    return t.fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(headers ?? (await signedHeaders(body))) },
      body,
    })
  }

  async function rows(t: Awaited<ReturnType<typeof setup>>['t']) {
    return t.run((ctx) => ctx.db.query('automationActivity').collect())
  }

  it('records a reminder write-back and reports it was created', async () => {
    const { t, loanId } = await setup()
    const res = await post(t, { loanId, kind: 'overdue_reminder', ref: TODAY, status: 'sent' })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ outcome: 'created' })
    expect(await rows(t)).toEqual([
      expect.objectContaining({ loanId, kind: 'overdue_reminder', ref: TODAY, status: 'sent', at: aboutAt(NOW) }),
    ])
  })

  it('is idempotent: the same write-back twice keeps one row', async () => {
    const { t, loanId } = await setup()
    const payload = { loanId, kind: 'overdue_reminder', ref: TODAY, status: 'sent' }
    await post(t, payload)
    const res = await post(t, payload)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ outcome: 'unchanged' })
    expect(await rows(t)).toHaveLength(1)
  })

  it('records a failed notification with its detail', async () => {
    const { t, loanId } = await setup()
    const res = await post(t, {
      loanId,
      kind: 'request_notification',
      ref: 'approved',
      status: 'failed',
      detail: 'SMTP 550 mailbox unavailable',
    })
    expect(res.status).toBe(200)
    expect((await rows(t))[0]).toMatchObject({ status: 'failed', detail: 'SMTP 550 mailbox unavailable' })
  })

  it('ignores fields it does not know', async () => {
    const { t, loanId } = await setup()
    const res = await post(t, { loanId, kind: 'overdue_reminder', ref: TODAY, status: 'sent', at: 0, key: 'x' })
    expect(res.status).toBe(200)
    expect((await rows(t))[0]).toMatchObject({ at: aboutAt(NOW), key: `overdue_reminder:${loanId}:${TODAY}` })
  })

  it('rejects a body that does not match its signature with 401 and records nothing', async () => {
    const { t, loanId } = await setup()
    const signedFor = JSON.stringify({ loanId, kind: 'overdue_reminder', ref: TODAY, status: 'failed' })
    const res = await post(t, { loanId, kind: 'overdue_reminder', ref: TODAY, status: 'sent' }, await signedHeaders(signedFor))
    expect(res.status).toBe(401)
    expect(await rows(t)).toEqual([])
  })

  it.each([
    ['malformed JSON', '{"loanId":'],
    ['a JSON array', '[]'],
    ['a missing status', { kind: 'overdue_reminder', ref: TODAY }],
    ['an unknown kind', { kind: 'sms', ref: TODAY, status: 'sent' }],
    ['an unknown status', { kind: 'overdue_reminder', ref: TODAY, status: 'queued' }],
    ['a bad reminder date', { kind: 'overdue_reminder', ref: '2027-13-01', status: 'sent' }],
    ['a non-string detail', { kind: 'overdue_reminder', ref: TODAY, status: 'sent', detail: 42 }],
  ])('rejects %s with 400', async (_, payload) => {
    const { t, loanId } = await setup()
    const body = typeof payload === 'string' ? payload : { loanId, ...payload }
    const res = await post(t, body)
    expect(res.status).toBe(400)
    expect(await rows(t)).toEqual([])
  })

  it('rejects an id that is not a loan id with 400', async () => {
    const { t } = await setup()
    const res = await post(t, { loanId: 'not-an-id', kind: 'overdue_reminder', ref: TODAY, status: 'sent' })
    expect(res.status).toBe(400)
  })

  it('answers 404 for a loan that no longer exists', async () => {
    const { t, loanId } = await setup()
    await t.run((ctx) => ctx.db.delete('loans', loanId))
    const res = await post(t, { loanId, kind: 'overdue_reminder', ref: TODAY, status: 'sent' })
    expect(res.status).toBe(404)
  })
})
