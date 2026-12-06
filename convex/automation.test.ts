// @vitest-environment edge-runtime
import { convexTest } from 'convex-test'
import { getFunctionName } from 'convex/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import { MAX_DELIVERY_ATTEMPTS, retryDelayMs } from './automation'
import { SIGNATURE_HEADER, TIMESTAMP_HEADER, signPayload } from './lib/signature'
import schema from './schema'
import { modules } from './test.setup'

const NOW = new Date('2027-03-10T09:00:00Z').getTime()
const WEBHOOK_URL = 'https://n8n.example.com/webhook/lendloop/loan-events'
const WEBHOOK_SECRET = 'webhook-secret'

const alice = {
  subject: 'user_alice',
  issuer: 'https://test.clerk.accounts.dev',
  email: 'alice@example.com',
  name: 'Alice',
}
const bob = { ...alice, subject: 'user_bob', email: 'bob@example.com', name: 'Bob' }
const carol = { ...alice, subject: 'user_carol', email: 'carol@example.com', name: 'Carol' }

const drill = {
  name: 'Cordless drill',
  category: 'power_tools' as const,
  condition: 'good' as const,
  description: 'Two batteries included.',
}

/** `YYYY-MM-DD` for NOW in UTC plus `offset` days. */
function day(offset: number) {
  return new Date(NOW + offset * 86_400_000).toISOString().slice(0, 10)
}

const deliver = getFunctionName(internal.automation.deliverLoanEvent)

/** Alice owns a drill; Bob and Carol are neighbors. */
async function setup() {
  const t = convexTest(schema, modules)
  const asAlice = t.withIdentity(alice)
  const asBob = t.withIdentity(bob)
  const asCarol = t.withIdentity(carol)
  const toolId = await asAlice.mutation(api.tools.create, drill)
  return { t, asAlice, asBob, asCarol, toolId }
}
type Setup = Awaited<ReturnType<typeof setup>>

/** Inserts a loan directly, so tests can place it anywhere in time and status. */
async function insertLoan(
  s: Setup,
  fields: { status: 'pending' | 'approved' | 'declined' | 'returned'; startDate: string; endDate: string },
  borrower: 'user_bob' | 'user_carol' = 'user_bob',
): Promise<Id<'loans'>> {
  await (borrower === 'user_bob' ? s.asBob : s.asCarol).mutation(api.users.store, {})
  return s.t.run(async (ctx) => {
    const tool = (await ctx.db.get('tools', s.toolId))!
    const user = (await ctx.db
      .query('users')
      .withIndex('by_clerk_user_id', (q) => q.eq('clerkUserId', borrower))
      .unique())!
    return ctx.db.insert('loans', { toolId: s.toolId, ownerId: tool.ownerId, borrowerId: user._id, ...fields })
  })
}

async function scheduled(t: Setup['t']) {
  return t.run((ctx) => ctx.db.system.query('_scheduled_functions').collect())
}

async function activity(t: Setup['t'], loanId: Id<'loans'>) {
  return t.run((ctx) =>
    ctx.db
      .query('automationActivity')
      .withIndex('by_loan_and_at', (q) => q.eq('loanId', loanId))
      .collect(),
  )
}

/** A stored time: convex-test's clock moves a millisecond per transaction, so allow some slack. */
const aboutAt = (ms: number) => expect.closeTo(ms, -3)

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

interface ScheduledDelivery {
  event: { loanId: string; status: string } & Record<string, unknown>
  attempt: number
}

async function deliveries(t: Setup['t'], loanId?: Id<'loans'>): Promise<ScheduledDelivery[]> {
  return (await scheduled(t))
    .filter((job) => job.name === deliver)
    .map((job) => job.args[0] as ScheduledDelivery)
    .filter((args) => loanId === undefined || args.event.loanId === loanId)
}

describe('loan status changes schedule a loan event', () => {
  it('schedules the first delivery of a new request, addressed to the owner with only the fields n8n needs', async () => {
    const s = await setup()
    const loanId = await s.asBob.mutation(api.loans.request, { toolId: s.toolId, startDate: day(1), endDate: day(3) })
    expect(await deliveries(s.t, loanId)).toEqual([
      {
        event: {
          eventId: `${loanId}:pending`,
          loanId,
          status: 'pending',
          recipient: { role: 'owner', name: 'Alice', email: 'alice@example.com' },
          counterpartName: 'Bob',
          toolName: 'Cordless drill',
          startDate: day(1),
          endDate: day(3),
        },
        attempt: 1,
      },
    ])
  })

  it('schedules one delivery per status change, addressed to the borrower after the request', async () => {
    const s = await setup()
    const loanId = await s.asBob.mutation(api.loans.request, { toolId: s.toolId, startDate: day(1), endDate: day(3) })
    await s.asAlice.mutation(api.loans.approve, { loanId })
    await s.asAlice.mutation(api.loans.markReturned, { loanId })
    const events = (await deliveries(s.t, loanId)).map(({ event }) => event)
    expect(events.map((event) => event.status)).toEqual(['pending', 'approved', 'returned'])
    expect(events[1]).toMatchObject({
      eventId: `${loanId}:approved`,
      recipient: { role: 'borrower', name: 'Bob', email: 'bob@example.com' },
      counterpartName: 'Alice',
    })
  })

  it('schedules a delivery to the borrower when a request is declined', async () => {
    const s = await setup()
    const loanId = await s.asBob.mutation(api.loans.request, { toolId: s.toolId, startDate: day(1), endDate: day(3) })
    await s.asAlice.mutation(api.loans.decline, { loanId })
    expect((await deliveries(s.t, loanId)).at(-1)?.event).toMatchObject({
      status: 'declined',
      recipient: { role: 'borrower', name: 'Bob' },
    })
  })

  it('schedules a decline, with the tool name, for each pending request when the tool is removed', async () => {
    const s = await setup()
    const bobLoan = await s.asBob.mutation(api.loans.request, { toolId: s.toolId, startDate: day(1), endDate: day(3) })
    const carolLoan = await s.asCarol.mutation(api.loans.request, { toolId: s.toolId, startDate: day(4), endDate: day(5) })
    await s.asAlice.mutation(api.tools.remove, { toolId: s.toolId })
    for (const [loanId, name] of [
      [bobLoan, 'Bob'],
      [carolLoan, 'Carol'],
    ] as const) {
      expect((await deliveries(s.t, loanId)).at(-1)).toEqual({
        event: expect.objectContaining({
          status: 'declined',
          toolName: 'Cordless drill',
          recipient: expect.objectContaining({ role: 'borrower', name }),
        }),
        attempt: 1,
      })
    }
  })

  it('gives a null email when the recipient has none on file', async () => {
    const s = await setup()
    const loanId = await s.asBob.mutation(api.loans.request, { toolId: s.toolId, startDate: day(1), endDate: day(3) })
    await s.t.run(async (ctx) => {
      const loan = (await ctx.db.get('loans', loanId))!
      await ctx.db.patch('users', loan.borrowerId, { email: undefined })
    })
    await s.asAlice.mutation(api.loans.approve, { loanId })
    expect((await deliveries(s.t, loanId)).at(-1)?.event.recipient).toEqual({ role: 'borrower', name: 'Bob', email: null })
  })

  it('schedules nothing when a mutation fails', async () => {
    const s = await setup()
    await expect(
      s.asAlice.mutation(api.loans.request, { toolId: s.toolId, startDate: day(1), endDate: day(3) }),
    ).rejects.toThrow()
    expect(await deliveries(s.t)).toEqual([])
  })
})

describe('automation.deliverLoanEvent', () => {
  function configure() {
    vi.stubEnv('N8N_LOAN_EVENTS_URL', WEBHOOK_URL)
    vi.stubEnv('N8N_WEBHOOK_SECRET', WEBHOOK_SECRET)
  }

  function stubFetch(respond: () => Response | Promise<Response>) {
    const fetchMock = vi.fn<typeof fetch>(async () => respond())
    vi.stubGlobal('fetch', fetchMock)
    return fetchMock
  }

  /** A new request, and the event its creation scheduled. */
  async function pendingLoan() {
    const s = await setup()
    const loanId = await s.asBob.mutation(api.loans.request, { toolId: s.toolId, startDate: day(1), endDate: day(3) })
    const [{ event }] = await deliveries(s.t, loanId)
    return { ...s, loanId, event: event as never }
  }

  it('POSTs the event as JSON, signed with the webhook secret and the current time', async () => {
    configure()
    const fetchMock = stubFetch(() => new Response(null, { status: 202 }))
    const { t, event } = await pendingLoan()

    await t.action(internal.automation.deliverLoanEvent, { event, attempt: 1 })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(WEBHOOK_URL)
    expect(init?.method).toBe('POST')
    const headers = new Headers(init?.headers)
    expect(headers.get('content-type')).toBe('application/json')
    const body = init?.body as string
    expect(JSON.parse(body)).toEqual(event)
    const timestamp = Math.floor(NOW / 1000)
    expect(headers.get(TIMESTAMP_HEADER)).toBe(String(timestamp))
    expect(headers.get(SIGNATURE_HEADER)).toBe(await signPayload(WEBHOOK_SECRET, timestamp, body))
  })

  it('records nothing and schedules nothing after a successful delivery', async () => {
    configure()
    stubFetch(() => new Response('ok', { status: 200 }))
    const { t, loanId, event } = await pendingLoan()
    const before = (await scheduled(t)).length

    await t.action(internal.automation.deliverLoanEvent, { event, attempt: 1 })

    expect((await scheduled(t)).length).toBe(before)
    expect(await activity(t, loanId)).toEqual([])
  })

  it('schedules the next attempt with backoff when n8n answers with an error', async () => {
    configure()
    stubFetch(() => new Response('nope', { status: 503 }))
    const { t, loanId, event } = await pendingLoan()

    await t.action(internal.automation.deliverLoanEvent, { event, attempt: 1 })

    const retries = (await scheduled(t)).filter(
      (job) => job.name === deliver && (job.args[0] as ScheduledDelivery).attempt === 2,
    )
    expect(retries).toHaveLength(1)
    expect(retries[0].args[0]).toEqual({ event, attempt: 2 })
    expect(retries[0].scheduledTime).toBe(NOW + retryDelayMs(1))
    expect(await activity(t, loanId)).toEqual([])
  })

  it('retries when the request throws (network error or timeout)', async () => {
    configure()
    stubFetch(() => Promise.reject(new TypeError('fetch failed')))
    const { t, event } = await pendingLoan()

    await t.action(internal.automation.deliverLoanEvent, { event, attempt: 3 })

    expect((await deliveries(t)).some(({ attempt }) => attempt === 4)).toBe(true)
  })

  it('records a failed notification after the last attempt, and retries no more', async () => {
    configure()
    stubFetch(() => new Response('nope', { status: 500 }))
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { t, loanId, event } = await pendingLoan()
    const before = (await scheduled(t)).length

    await t.action(internal.automation.deliverLoanEvent, { event, attempt: MAX_DELIVERY_ATTEMPTS })

    expect((await scheduled(t)).length).toBe(before)
    const rows = await activity(t, loanId)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      kind: 'request_notification',
      ref: 'pending',
      key: `request_notification:${loanId}:pending`,
      status: 'failed',
      at: aboutAt(NOW),
    })
    expect(rows[0].detail).toContain('500')
    expect(errorSpy).toHaveBeenCalled()
  })

  it('delivers through retries until n8n accepts', async () => {
    configure()
    let calls = 0
    const fetchMock = stubFetch(() => new Response(null, { status: ++calls < 3 ? 502 : 202 }))
    const { t, loanId } = await pendingLoan()

    await t.finishAllScheduledFunctions(vi.runAllTimers)

    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(await activity(t, loanId)).toEqual([])
  })

  it('records a failed notification at once, without retrying, when n8n is not configured', async () => {
    const fetchMock = stubFetch(() => new Response(null, { status: 202 }))
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { t, loanId, event } = await pendingLoan()
    const before = (await scheduled(t)).length

    await t.action(internal.automation.deliverLoanEvent, { event, attempt: 1 })

    expect(fetchMock).not.toHaveBeenCalled()
    expect((await scheduled(t)).length).toBe(before)
    const rows = await activity(t, loanId)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ kind: 'request_notification', ref: 'pending', status: 'failed' })
    expect(rows[0].detail).toMatch(/not configured/)
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('N8N_WEBHOOK_SECRET'))
  })

  it('gives up quietly on a loan that was deleted before the last attempt', async () => {
    configure()
    stubFetch(() => new Response('nope', { status: 500 }))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { t, loanId, event } = await pendingLoan()
    await t.run((ctx) => ctx.db.delete('loans', loanId))

    await expect(
      t.action(internal.automation.deliverLoanEvent, { event, attempt: MAX_DELIVERY_ATTEMPTS }),
    ).resolves.toBeNull()
  })
})

describe('retryDelayMs', () => {
  it('backs off exponentially from 30 seconds', () => {
    expect([1, 2, 3, 4].map(retryDelayMs)).toEqual([30_000, 120_000, 480_000, 1_920_000])
  })
})

describe('automation.recordActivity', () => {
  async function approvedLoan() {
    const s = await setup()
    const loanId = await insertLoan(s, { status: 'approved', startDate: day(-5), endDate: day(-2) })
    return { ...s, loanId }
  }

  it('creates a row keyed by kind, loan and ref', async () => {
    const { t, loanId } = await approvedLoan()
    const outcome = await t.mutation(internal.automation.recordActivity, {
      loanId,
      kind: 'overdue_reminder',
      ref: day(0),
      status: 'sent',
    })
    expect(outcome).toBe('created')
    expect(await activity(t, loanId)).toEqual([
      expect.objectContaining({
        loanId,
        kind: 'overdue_reminder',
        ref: day(0),
        key: `overdue_reminder:${loanId}:${day(0)}`,
        status: 'sent',
        at: aboutAt(NOW),
      }),
    ])
  })

  it('is idempotent: a retried write-back changes nothing', async () => {
    const { t, loanId } = await approvedLoan()
    const args = { loanId, kind: 'overdue_reminder' as const, ref: day(0), status: 'sent' as const }
    await t.mutation(internal.automation.recordActivity, args)
    const [first] = await activity(t, loanId)
    vi.setSystemTime(NOW + 60_000)
    expect(await t.mutation(internal.automation.recordActivity, args)).toBe('unchanged')
    const rows = await activity(t, loanId)
    expect(rows).toHaveLength(1)
    expect(rows[0].at).toBe(first.at)
  })

  it('upgrades a failure to sent when a later attempt succeeds', async () => {
    const { t, loanId } = await approvedLoan()
    const base = { loanId, kind: 'overdue_reminder' as const, ref: day(0) }
    await t.mutation(internal.automation.recordActivity, { ...base, status: 'failed', detail: 'SMTP timeout' })
    vi.setSystemTime(NOW + 60_000)
    expect(await t.mutation(internal.automation.recordActivity, { ...base, status: 'sent' })).toBe('updated')
    const rows = await activity(t, loanId)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ status: 'sent', at: aboutAt(NOW + 60_000) })
    expect(rows[0].detail).toBeUndefined()
  })

  it('clears the failure reason on the upgrade to sent, even if the write-back sends a detail', async () => {
    const { t, loanId } = await approvedLoan()
    const base = { loanId, kind: 'overdue_reminder' as const, ref: day(0) }
    await t.mutation(internal.automation.recordActivity, { ...base, status: 'failed', detail: 'SMTP timeout' })
    await t.mutation(internal.automation.recordActivity, { ...base, status: 'sent', detail: 'SMTP timeout' })
    const rows = await activity(t, loanId)
    expect(rows[0].status).toBe('sent')
    expect(rows[0].detail).toBeUndefined()
  })

  it('never downgrades sent to failed', async () => {
    const { t, loanId } = await approvedLoan()
    const base = { loanId, kind: 'overdue_reminder' as const, ref: day(0) }
    await t.mutation(internal.automation.recordActivity, { ...base, status: 'sent' })
    expect(await t.mutation(internal.automation.recordActivity, { ...base, status: 'failed' })).toBe('unchanged')
    expect((await activity(t, loanId))[0].status).toBe('sent')
  })

  it('keeps one row per day for reminders', async () => {
    const { t, loanId } = await approvedLoan()
    await t.mutation(internal.automation.recordActivity, { loanId, kind: 'overdue_reminder', ref: day(-1), status: 'sent' })
    await t.mutation(internal.automation.recordActivity, { loanId, kind: 'overdue_reminder', ref: day(0), status: 'sent' })
    expect(await activity(t, loanId)).toHaveLength(2)
  })

  it('rejects a reminder ref that is not a real date', async () => {
    const { t, loanId } = await approvedLoan()
    await expect(
      t.mutation(internal.automation.recordActivity, { loanId, kind: 'overdue_reminder', ref: 'today', status: 'sent' }),
    ).rejects.toThrow(/invalid_argument|ref/)
  })

  it('rejects a notification ref that is not a loan status', async () => {
    const { t, loanId } = await approvedLoan()
    await expect(
      t.mutation(internal.automation.recordActivity, {
        loanId,
        kind: 'request_notification',
        ref: 'archived',
        status: 'sent',
      }),
    ).rejects.toThrow(/invalid_argument|ref/)
  })

  it('rejects a loanId that is not a loan id with invalid_argument', async () => {
    const { t, toolId } = await approvedLoan()
    for (const loanId of ['not-an-id', toolId]) {
      await expect(
        t.mutation(internal.automation.recordActivity, { loanId, kind: 'overdue_reminder', ref: day(0), status: 'sent' }),
      ).rejects.toThrow(/invalid_argument|loan id/)
    }
  })

  it('rejects an unknown loan with not_found', async () => {
    const { t, loanId } = await approvedLoan()
    await t.run((ctx) => ctx.db.delete('loans', loanId))
    await expect(
      t.mutation(internal.automation.recordActivity, { loanId, kind: 'overdue_reminder', ref: day(0), status: 'sent' }),
    ).rejects.toThrow(/not_found/)
  })

  it('truncates a long detail', async () => {
    const { t, loanId } = await approvedLoan()
    await t.mutation(internal.automation.recordActivity, {
      loanId,
      kind: 'overdue_reminder',
      ref: day(0),
      status: 'failed',
      detail: 'x'.repeat(5000),
    })
    expect((await activity(t, loanId))[0].detail!.length).toBeLessThanOrEqual(500)
  })
})

describe('automation.overdueLoans', () => {
  /** The loans on the first page for today. */
  async function overdue(s: Setup) {
    return (await s.t.query(internal.automation.overdueLoans, { today: day(0), cursor: null })).loans
  }

  it('lists approved loans whose end date is before today, oldest first', async () => {
    const s = await setup()
    const older = await insertLoan(s, { status: 'approved', startDate: day(-10), endDate: day(-4) })
    const newer = await insertLoan(s, { status: 'approved', startDate: day(-3), endDate: day(-1) }, 'user_carol')

    const rows = await overdue(s)

    expect(rows).toEqual([
      {
        loanId: older,
        borrowerName: 'Bob',
        borrowerEmail: 'bob@example.com',
        ownerName: 'Alice',
        toolName: 'Cordless drill',
        endDate: day(-4),
        daysOverdue: 4,
      },
      expect.objectContaining({ loanId: newer, borrowerName: 'Carol', daysOverdue: 1 }),
    ])
  })

  it('leaves out loans due today or later, and loans not approved', async () => {
    const s = await setup()
    await insertLoan(s, { status: 'approved', startDate: day(-2), endDate: day(0) })
    await insertLoan(s, { status: 'pending', startDate: day(-5), endDate: day(-2) })
    await insertLoan(s, { status: 'returned', startDate: day(-5), endDate: day(-2) })
    await insertLoan(s, { status: 'declined', startDate: day(-5), endDate: day(-2) })
    expect(await overdue(s)).toEqual([])
  })

  it("leaves out a loan already reminded today, so a re-run doesn't remind twice", async () => {
    const s = await setup()
    const loanId = await insertLoan(s, { status: 'approved', startDate: day(-5), endDate: day(-2) })
    await s.t.mutation(internal.automation.recordActivity, { loanId, kind: 'overdue_reminder', ref: day(0), status: 'sent' })
    expect(await overdue(s)).toEqual([])
  })

  it('still lists a loan whose reminder failed today, or was sent on an earlier day', async () => {
    const s = await setup()
    const failedToday = await insertLoan(s, { status: 'approved', startDate: day(-5), endDate: day(-2) })
    const sentYesterday = await insertLoan(s, { status: 'approved', startDate: day(-5), endDate: day(-2) }, 'user_carol')
    await s.t.mutation(internal.automation.recordActivity, {
      loanId: failedToday,
      kind: 'overdue_reminder',
      ref: day(0),
      status: 'failed',
    })
    await s.t.mutation(internal.automation.recordActivity, {
      loanId: sentYesterday,
      kind: 'overdue_reminder',
      ref: day(-1),
      status: 'sent',
    })
    const ids = (await overdue(s)).map((row) => row.loanId)
    expect(ids.sort()).toEqual([failedToday, sentYesterday].sort())
  })

  it('skips loans whose tool was deleted', async () => {
    const s = await setup()
    await insertLoan(s, { status: 'approved', startDate: day(-5), endDate: day(-2) })
    await s.t.run((ctx) => ctx.db.delete('tools', s.toolId))
    expect(await overdue(s)).toEqual([])
  })

  it('pages through every overdue loan, ending with a null cursor', async () => {
    const s = await setup()
    const ids = [
      await insertLoan(s, { status: 'approved', startDate: day(-9), endDate: day(-6) }),
      await insertLoan(s, { status: 'approved', startDate: day(-9), endDate: day(-5) }),
      await insertLoan(s, { status: 'approved', startDate: day(-9), endDate: day(-4) }),
    ]
    const first = await s.t.query(internal.automation.overdueLoans, { today: day(0), cursor: null, pageSize: 2 })
    expect(first.loans.map((row) => row.loanId)).toEqual(ids.slice(0, 2))
    expect(first.cursor).toEqual(expect.any(String))
    const second = await s.t.query(internal.automation.overdueLoans, { today: day(0), cursor: first.cursor, pageSize: 2 })
    expect(second.loans.map((row) => row.loanId)).toEqual(ids.slice(2))
    expect(second.cursor).toBeNull()
  })

  it('keeps paging past loans already reminded today, so later loans are still reached', async () => {
    const s = await setup()
    const reminded = [
      await insertLoan(s, { status: 'approved', startDate: day(-9), endDate: day(-6) }),
      await insertLoan(s, { status: 'approved', startDate: day(-9), endDate: day(-5) }),
    ]
    const later = await insertLoan(s, { status: 'approved', startDate: day(-9), endDate: day(-4) })
    for (const loanId of reminded) {
      await s.t.mutation(internal.automation.recordActivity, { loanId, kind: 'overdue_reminder', ref: day(0), status: 'sent' })
    }
    const first = await s.t.query(internal.automation.overdueLoans, { today: day(0), cursor: null, pageSize: 2 })
    expect(first.loans).toEqual([])
    const second = await s.t.query(internal.automation.overdueLoans, { today: day(0), cursor: first.cursor, pageSize: 2 })
    expect(second.loans.map((row) => row.loanId)).toEqual([later])
  })

  it('rejects a today that is not a real date', async () => {
    const s = await setup()
    await expect(s.t.query(internal.automation.overdueLoans, { today: '2027-02-30', cursor: null })).rejects.toThrow()
  })
})

describe('latest automation activity on the request lists', () => {
  it('shows each side the newest activity on their loans, and null when there is none', async () => {
    const s = await setup()
    const loanId = await insertLoan(s, { status: 'approved', startDate: day(-5), endDate: day(-2) })
    expect((await s.asBob.query(api.loans.myRequests, {}))[0].lastAutomation).toBeNull()
    expect((await s.asAlice.query(api.loans.incoming, {}))[0].lastAutomation).toBeNull()

    await s.t.mutation(internal.automation.recordActivity, {
      loanId,
      kind: 'request_notification',
      ref: 'approved',
      status: 'sent',
    })
    vi.setSystemTime(NOW + 3_600_000)
    await s.t.mutation(internal.automation.recordActivity, { loanId, kind: 'overdue_reminder', ref: day(0), status: 'sent' })

    const expected = { kind: 'overdue_reminder', status: 'sent', at: aboutAt(NOW + 3_600_000), recipient: 'borrower' }
    expect((await s.asBob.query(api.loans.myRequests, {}))[0].lastAutomation).toEqual(expected)
    expect((await s.asAlice.query(api.loans.incoming, {}))[0].lastAutomation).toEqual(expected)
  })

  it('names the owner as the recipient of a new-request notification', async () => {
    const s = await setup()
    const loanId = await insertLoan(s, { status: 'pending', startDate: day(1), endDate: day(2) })
    await s.t.mutation(internal.automation.recordActivity, {
      loanId,
      kind: 'request_notification',
      ref: 'pending',
      status: 'failed',
    })
    expect((await s.asBob.query(api.loans.myRequests, {}))[0].lastAutomation).toEqual({
      kind: 'request_notification',
      status: 'failed',
      at: aboutAt(NOW),
      recipient: 'owner',
    })
  })
})
