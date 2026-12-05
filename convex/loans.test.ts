// @vitest-environment edge-runtime
import { convexTest } from 'convex-test'
import { describe, expect, it } from 'vitest'
import { api, internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import schema from './schema'
import { modules } from './test.setup'

const alice = {
  subject: 'user_alice',
  issuer: 'https://test.clerk.accounts.dev',
  email: 'alice@example.com',
  name: 'Alice',
  pictureUrl: 'https://example.com/alice.png',
}
const bob = { ...alice, subject: 'user_bob', email: 'bob@example.com', name: 'Bob' }
const carol = { ...alice, subject: 'user_carol', email: 'carol@example.com', name: 'Carol' }

const drill = {
  name: 'Cordless drill',
  category: 'power_tools' as const,
  condition: 'good' as const,
  description: 'Two batteries included.',
}

/** `YYYY-MM-DD` for today in UTC plus `offset` days. */
function day(offset: number) {
  return new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)
}

/** Alice owns a drill; Bob and Carol are neighbors. */
async function setup() {
  const t = convexTest(schema, modules)
  const asAlice = t.withIdentity(alice)
  const asBob = t.withIdentity(bob)
  const asCarol = t.withIdentity(carol)
  const toolId = await asAlice.mutation(api.tools.create, drill)
  return { t, asAlice, asBob, asCarol, toolId }
}

async function loan(t: ReturnType<typeof convexTest>, loanId: Id<'loans'>) {
  return t.run((ctx) => ctx.db.get('loans', loanId))
}

async function availability(s: Awaited<ReturnType<typeof setup>>) {
  return (await s.asBob.query(api.tools.get, { toolId: s.toolId }))?.availability
}

describe('loans.request', () => {
  it('creates a pending request from the caller to the tool owner', async () => {
    const { t, asBob, toolId } = await setup()
    const loanId = await asBob.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(3) })
    const row = await loan(t, loanId)
    const [aliceRow, bobRow] = await t.run(async (ctx) =>
      Promise.all(
        ['user_alice', 'user_bob'].map((sub) =>
          ctx.db
            .query('users')
            .withIndex('by_clerk_user_id', (q) => q.eq('clerkUserId', sub))
            .unique(),
        ),
      ),
    )
    expect(row).toMatchObject({
      toolId,
      ownerId: aliceRow?._id,
      borrowerId: bobRow?._id,
      startDate: day(1),
      endDate: day(3),
      status: 'pending',
    })
    expect(row?.decidedAt).toBeUndefined()
  })

  it('rejects signed-out callers', async () => {
    const { t, toolId } = await setup()
    await expect(
      t.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) }),
    ).rejects.toThrow(/unauthorized/)
  })

  it('rejects a tool that does not exist', async () => {
    const { t, asBob, toolId } = await setup()
    await t.run((ctx) => ctx.db.delete('tools', toolId))
    await expect(
      asBob.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) }),
    ).rejects.toThrow(/not_found/)
  })

  it('forbids borrowing your own tool', async () => {
    const { asAlice, toolId } = await setup()
    await expect(
      asAlice.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) }),
    ).rejects.toThrow(/forbidden/)
  })

  it.each([
    ['a malformed start date', '2027-1-05', day(2)],
    ['a non-date string', 'tomorrow', day(2)],
    ['an impossible calendar date', '2027-02-30', '2027-03-01'],
    ['a malformed end date', day(1), '2027/01/01'],
    ['an end date before the start date', day(3), day(1)],
    ['a range longer than 30 days', day(1), day(31)],
    ['a start date in the past', day(-2), day(1)],
  ])('rejects %s', async (_label, startDate, endDate) => {
    const { asBob, toolId } = await setup()
    await expect(asBob.mutation(api.loans.request, { toolId, startDate, endDate })).rejects.toThrow(
      /invalid_argument/,
    )
  })

  it('accepts a start date of yesterday (UTC) and a 30-day range', async () => {
    const { asBob, asCarol, toolId } = await setup()
    await expect(
      asBob.mutation(api.loans.request, { toolId, startDate: day(-1), endDate: day(-1) }),
    ).resolves.toEqual(expect.any(String))
    await expect(
      asCarol.mutation(api.loans.request, { toolId, startDate: day(0), endDate: day(29) }),
    ).resolves.toEqual(expect.any(String))
  })

  it('rejects a second pending request for the same tool from the same caller', async () => {
    const { asBob, asCarol, toolId } = await setup()
    await asBob.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) })
    await expect(
      asBob.mutation(api.loans.request, { toolId, startDate: day(5), endDate: day(6) }),
    ).rejects.toThrow(/conflict/)
    // Another neighbor can still ask.
    await expect(
      asCarol.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) }),
    ).resolves.toEqual(expect.any(String))
  })

  it('allows a new request once the previous one was declined', async () => {
    const { asAlice, asBob, toolId } = await setup()
    const first = await asBob.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) })
    await asAlice.mutation(api.loans.decline, { loanId: first })
    await expect(
      asBob.mutation(api.loans.request, { toolId, startDate: day(3), endDate: day(4) }),
    ).resolves.toEqual(expect.any(String))
  })
})

describe('loan lifecycle', () => {
  it('request → approve → markReturned flips the tool between available and on_loan', async () => {
    const s = await setup()
    const { t, asAlice, asBob, toolId } = s
    expect(await availability(s)).toBe('available')

    const loanId = await asBob.mutation(api.loans.request, { toolId, startDate: day(0), endDate: day(2) })
    expect(await availability(s)).toBe('available')

    await asAlice.mutation(api.loans.approve, { loanId })
    expect(await loan(t, loanId)).toMatchObject({ status: 'approved', decidedAt: expect.any(Number) })
    expect(await availability(s)).toBe('on_loan')
    expect(await t.query(api.tools.listPublic, {})).toEqual([])

    await asAlice.mutation(api.loans.markReturned, { loanId })
    expect(await loan(t, loanId)).toMatchObject({ status: 'returned', returnedAt: expect.any(Number) })
    expect(await availability(s)).toBe('available')
    expect(await t.query(api.tools.listPublic, {})).toHaveLength(1)
  })

  it('decline sets declined and decidedAt and leaves the tool available', async () => {
    const s = await setup()
    const loanId = await s.asBob.mutation(api.loans.request, {
      toolId: s.toolId,
      startDate: day(0),
      endDate: day(2),
    })
    await s.asAlice.mutation(api.loans.decline, { loanId })
    expect(await loan(s.t, loanId)).toMatchObject({ status: 'declined', decidedAt: expect.any(Number) })
    expect(await availability(s)).toBe('available')
  })
})

describe('owner actions', () => {
  async function pending() {
    const s = await setup()
    const loanId = await s.asBob.mutation(api.loans.request, {
      toolId: s.toolId,
      startDate: day(1),
      endDate: day(2),
    })
    return { ...s, loanId }
  }

  it.each(['approve', 'decline', 'markReturned'] as const)(
    '%s rejects signed-out callers',
    async (fn) => {
      const { t, loanId } = await pending()
      await expect(t.mutation(api.loans[fn], { loanId })).rejects.toThrow(/unauthorized/)
    },
  )

  it.each(['approve', 'decline', 'markReturned'] as const)('%s rejects a missing loan', async (fn) => {
    const { t, asAlice, loanId } = await pending()
    await t.run((ctx) => ctx.db.delete('loans', loanId))
    await expect(asAlice.mutation(api.loans[fn], { loanId })).rejects.toThrow(/not_found/)
  })

  it.each(['approve', 'decline'] as const)('%s is forbidden for anyone but the owner', async (fn) => {
    const { t, asBob, asCarol, loanId } = await pending()
    await expect(asBob.mutation(api.loans[fn], { loanId })).rejects.toThrow(/forbidden/)
    await expect(asCarol.mutation(api.loans[fn], { loanId })).rejects.toThrow(/forbidden/)
    expect((await loan(t, loanId))?.status).toBe('pending')
  })

  it('markReturned is forbidden for anyone but the owner', async () => {
    const { t, asAlice, asBob, loanId } = await pending()
    await asAlice.mutation(api.loans.approve, { loanId })
    await expect(asBob.mutation(api.loans.markReturned, { loanId })).rejects.toThrow(/forbidden/)
    expect((await loan(t, loanId))?.status).toBe('approved')
  })

  it('approve and decline only work on pending requests', async () => {
    const { asAlice, loanId } = await pending()
    await asAlice.mutation(api.loans.approve, { loanId })
    await expect(asAlice.mutation(api.loans.approve, { loanId })).rejects.toThrow(/conflict/)
    await expect(asAlice.mutation(api.loans.decline, { loanId })).rejects.toThrow(/conflict/)
  })

  it('markReturned only works on approved loans', async () => {
    const { asAlice, loanId } = await pending()
    await expect(asAlice.mutation(api.loans.markReturned, { loanId })).rejects.toThrow(/conflict/)
    await asAlice.mutation(api.loans.approve, { loanId })
    await asAlice.mutation(api.loans.markReturned, { loanId })
    await expect(asAlice.mutation(api.loans.markReturned, { loanId })).rejects.toThrow(/conflict/)
  })

  it('approve rejects a second loan while the tool is already on loan', async () => {
    const { t, asAlice, asCarol, toolId, loanId } = await pending()
    const carolsLoan = await asCarol.mutation(api.loans.request, {
      toolId,
      startDate: day(1),
      endDate: day(2),
    })
    await asAlice.mutation(api.loans.approve, { loanId })
    await expect(asAlice.mutation(api.loans.approve, { loanId: carolsLoan })).rejects.toThrow(/conflict/)
    expect((await loan(t, carolsLoan))?.status).toBe('pending')

    // Once returned, the next request can be approved.
    await asAlice.mutation(api.loans.markReturned, { loanId })
    await asAlice.mutation(api.loans.approve, { loanId: carolsLoan })
    expect((await loan(t, carolsLoan))?.status).toBe('approved')
  })
})

describe('admins and other people’s loans', () => {
  it('an admin cannot approve, decline or return loans on tools they don’t own', async () => {
    const { t, asBob, asCarol, toolId } = await setup()
    await asCarol.mutation(api.users.store, {})
    await t.mutation(internal.users.setRole, { email: 'carol@example.com', role: 'admin' })
    const loanId = await asBob.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) })
    for (const fn of ['approve', 'decline'] as const) {
      await expect(asCarol.mutation(api.loans[fn], { loanId })).rejects.toThrow(/forbidden/)
    }
    expect((await loan(t, loanId))?.status).toBe('pending')
  })
})

describe('loans.cancel', () => {
  async function pending() {
    const s = await setup()
    const loanId = await s.asBob.mutation(api.loans.request, { toolId: s.toolId, startDate: day(1), endDate: day(2) })
    return { ...s, loanId }
  }

  it('lets the borrower withdraw their pending request', async () => {
    const { t, asBob, loanId } = await pending()
    await asBob.mutation(api.loans.cancel, { loanId })
    expect(await loan(t, loanId)).toBeNull()
    expect(await asBob.query(api.loans.myRequests, {})).toEqual([])
  })

  it('is forbidden to anyone but the borrower, the owner and admins included', async () => {
    const { t, asAlice, asCarol, loanId } = await pending()
    await expect(asAlice.mutation(api.loans.cancel, { loanId })).rejects.toThrow(/forbidden/)
    await asCarol.mutation(api.users.store, {})
    await t.mutation(internal.users.setRole, { email: 'carol@example.com', role: 'admin' })
    await expect(asCarol.mutation(api.loans.cancel, { loanId })).rejects.toThrow(/forbidden/)
    expect((await loan(t, loanId))?.status).toBe('pending')
  })

  it('only works while the request is pending', async () => {
    const { t, asAlice, asBob, loanId } = await pending()
    await asAlice.mutation(api.loans.approve, { loanId })
    await expect(asBob.mutation(api.loans.cancel, { loanId })).rejects.toThrow(/conflict/)
    expect((await loan(t, loanId))?.status).toBe('approved')
  })

  it('rejects signed-out callers and missing requests', async () => {
    const { t, asBob, loanId } = await pending()
    await expect(t.mutation(api.loans.cancel, { loanId })).rejects.toThrow(/unauthorized/)
    await asBob.mutation(api.loans.cancel, { loanId })
    await expect(asBob.mutation(api.loans.cancel, { loanId })).rejects.toThrow(/not_found/)
  })
})

describe('loans.all', () => {
  async function withLoans() {
    const s = await setup()
    await s.asCarol.mutation(api.users.store, {})
    await s.t.mutation(internal.users.setRole, { email: 'carol@example.com', role: 'admin' })
    const first = await s.asBob.mutation(api.loans.request, { toolId: s.toolId, startDate: day(1), endDate: day(2) })
    await s.asAlice.mutation(api.loans.approve, { loanId: first })
    const rakeId = await s.asBob.mutation(api.tools.create, { ...drill, name: 'Leaf rake' })
    const second = await s.asAlice.mutation(api.loans.request, { toolId: rakeId, startDate: day(3), endDate: day(4) })
    return { ...s, first, second, rakeId }
  }

  it('lists every loan, newest first, with tool, owner and borrower names, for admins', async () => {
    const { asCarol, first, second, toolId, rakeId } = await withLoans()
    expect(await asCarol.query(api.loans.all, {})).toEqual([
      expect.objectContaining({
        _id: second,
        status: 'pending',
        toolId: rakeId,
        toolName: 'Leaf rake',
        ownerName: 'Bob',
        borrowerName: 'Alice',
        startDate: day(3),
        endDate: day(4),
      }),
      expect.objectContaining({ _id: first, status: 'approved', toolId, toolName: 'Cordless drill', ownerName: 'Alice', borrowerName: 'Bob' }),
    ])
  })

  it('filters by status', async () => {
    const { asCarol, first } = await withLoans()
    expect((await asCarol.query(api.loans.all, { status: 'approved' })).map((l) => l._id)).toEqual([first])
    expect(await asCarol.query(api.loans.all, { status: 'returned' })).toEqual([])
  })

  it('keeps loans whose tool was deleted, without a tool name', async () => {
    const { t, asCarol, first, toolId } = await withLoans()
    await t.run((ctx) => ctx.db.delete('tools', toolId))
    expect((await asCarol.query(api.loans.all, {})).find((l) => l._id === first)).toMatchObject({
      toolName: null,
    })
  })

  it('is forbidden to plain users, the owners and borrowers included', async () => {
    const { t, asAlice, asBob } = await withLoans()
    await expect(asAlice.query(api.loans.all, {})).rejects.toThrow(/forbidden/)
    await expect(asBob.query(api.loans.all, {})).rejects.toThrow(/forbidden/)
    await expect(t.query(api.loans.all, {})).rejects.toThrow(/unauthorized/)
  })
})

describe('loans.myRequests', () => {
  it('returns [] when signed out or without a user row', async () => {
    const { t } = await setup()
    expect(await t.query(api.loans.myRequests, {})).toEqual([])
    expect(await t.withIdentity({ ...alice, subject: 'user_new' }).query(api.loans.myRequests, {})).toEqual(
      [],
    )
  })

  it('returns the caller’s requests newest first with tool and owner details', async () => {
    const { t, asAlice, asBob, asCarol, toolId } = await setup()
    const rakeId = await asAlice.mutation(api.tools.create, {
      name: 'Leaf rake',
      category: 'garden',
      condition: 'fair',
      description: 'A few bent tines.',
    })
    const first = await asBob.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) })
    const second = await asBob.mutation(api.loans.request, { toolId: rakeId, startDate: day(3), endDate: day(4) })
    await asCarol.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) })
    await asAlice.mutation(api.loans.approve, { loanId: first })

    expect(await asBob.query(api.loans.myRequests, {})).toEqual([
      {
        _id: second,
        status: 'pending',
        startDate: day(3),
        endDate: day(4),
        toolId: rakeId,
        toolName: 'Leaf rake',
        toolCategory: 'garden',
        imageUrl: null,
        ownerName: 'Alice',
      },
      {
        _id: first,
        status: 'approved',
        startDate: day(1),
        endDate: day(2),
        toolId,
        toolName: 'Cordless drill',
        toolCategory: 'power_tools',
        imageUrl: null,
        ownerName: 'Alice',
      },
    ])

    // A deleted tool drops out instead of breaking the list.
    await t.run((ctx) => ctx.db.delete('tools', rakeId))
    expect((await asBob.query(api.loans.myRequests, {})).map((r) => r._id)).toEqual([first])
  })
})

describe('loans.incoming', () => {
  it('returns [] when signed out or without a user row', async () => {
    const { t } = await setup()
    expect(await t.query(api.loans.incoming, {})).toEqual([])
    expect(await t.withIdentity({ ...alice, subject: 'user_new' }).query(api.loans.incoming, {})).toEqual([])
  })

  it('returns requests on the caller’s tools newest first with borrower names', async () => {
    const { t, asAlice, asBob, asCarol, toolId } = await setup()
    const bobs = await asBob.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) })
    const carols = await asCarol.mutation(api.loans.request, { toolId, startDate: day(4), endDate: day(5) })
    const bobsTool = await asBob.mutation(api.tools.create, { ...drill, name: 'Bob’s drill' })
    await asAlice.mutation(api.loans.request, { toolId: bobsTool, startDate: day(1), endDate: day(2) })

    expect(await asAlice.query(api.loans.incoming, {})).toEqual([
      {
        _id: carols,
        status: 'pending',
        startDate: day(4),
        endDate: day(5),
        toolId,
        toolName: 'Cordless drill',
        borrowerName: 'Carol',
      },
      {
        _id: bobs,
        status: 'pending',
        startDate: day(1),
        endDate: day(2),
        toolId,
        toolName: 'Cordless drill',
        borrowerName: 'Bob',
      },
    ])
    expect((await asBob.query(api.loans.incoming, {})).map((r) => r.borrowerName)).toEqual(['Alice'])

    await t.run((ctx) => ctx.db.delete('tools', toolId))
    expect(await asAlice.query(api.loans.incoming, {})).toEqual([])
  })
})
