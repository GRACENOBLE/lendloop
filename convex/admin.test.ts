// @vitest-environment edge-runtime
import { convexTest, type TestConvex } from 'convex-test'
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
const dana = { ...alice, subject: 'user_dana', email: 'dana@example.com', name: 'Dana' }

const drill = {
  name: 'Cordless drill',
  category: 'power_tools' as const,
  condition: 'good' as const,
  description: 'Two batteries included.',
}

const firstPage = { paginationOpts: { numItems: 10, cursor: null } }

/** `YYYY-MM-DD` for today in UTC plus `offset` days. */
function day(offset: number) {
  return new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)
}

/** Alice owns a drill; Bob is a neighbor; Dana is an admin. */
async function setup() {
  const t = convexTest(schema, modules)
  const asAlice = t.withIdentity(alice)
  const asBob = t.withIdentity(bob)
  const asDana = t.withIdentity(dana)
  await asDana.mutation(api.users.store, {})
  await t.mutation(internal.admin.setRole, { clerkUserId: dana.subject, role: 'admin' })
  const toolId = await asAlice.mutation(api.tools.create, drill)
  return { t, asAlice, asBob, asDana, toolId }
}

function userId(t: TestConvex<typeof schema>, clerkUserId: string) {
  return t.run(async (ctx) => {
    const user = await ctx.db
      .query('users')
      .withIndex('by_clerk_user_id', (q) => q.eq('clerkUserId', clerkUserId))
      .unique()
    if (!user) throw new Error(`no user ${clerkUserId}`)
    return user._id
  })
}

describe('admin.setRole', () => {
  it('sets the role of a stored user', async () => {
    const { t } = await setup()
    const danaId = await userId(t, dana.subject)
    expect((await t.run((ctx) => ctx.db.get('users', danaId)))?.role).toBe('admin')

    await t.mutation(internal.admin.setRole, { clerkUserId: dana.subject, role: 'user' })
    expect((await t.run((ctx) => ctx.db.get('users', danaId)))?.role).toBe('user')
  })

  it('throws not_found for an unknown Clerk user id', async () => {
    const { t } = await setup()
    await expect(
      t.mutation(internal.admin.setRole, { clerkUserId: 'user_nobody', role: 'admin' }),
    ).rejects.toThrow(/not_found/)
  })
})

describe('admin.allLoans', () => {
  it('rejects signed-out callers', async () => {
    const { t } = await setup()
    await expect(t.query(api.admin.allLoans, firstPage)).rejects.toThrow(/unauthorized/)
  })

  it('rejects a signed-in caller without a user row', async () => {
    const { t } = await setup()
    await expect(
      t.withIdentity({ ...alice, subject: 'user_new' }).query(api.admin.allLoans, firstPage),
    ).rejects.toThrow(/unauthorized/)
  })

  it('is forbidden for regular users', async () => {
    const { asAlice, asBob } = await setup()
    await asBob.mutation(api.users.store, {})
    await expect(asAlice.query(api.admin.allLoans, firstPage)).rejects.toThrow(/forbidden/)
    await expect(asBob.query(api.admin.allLoans, firstPage)).rejects.toThrow(/forbidden/)
  })

  it('returns every loan newest first with tool, owner and borrower details', async () => {
    const { t, asAlice, asBob, asDana, toolId } = await setup()
    const first = await asBob.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) })
    await asAlice.mutation(api.loans.approve, { loanId: first })
    const bobsTool = await asBob.mutation(api.tools.create, { ...drill, name: 'Bob’s saw' })
    const second = await asAlice.mutation(api.loans.request, {
      toolId: bobsTool,
      startDate: day(3),
      endDate: day(4),
    })
    const [aliceId, bobId] = await Promise.all([userId(t, alice.subject), userId(t, bob.subject)])

    const result = await asDana.query(api.admin.allLoans, firstPage)
    expect(result.isDone).toBe(true)
    expect(result.page).toEqual([
      {
        _id: second,
        status: 'pending',
        startDate: day(3),
        endDate: day(4),
        _creationTime: expect.any(Number),
        toolId: bobsTool,
        toolName: 'Bob’s saw',
        ownerId: bobId,
        ownerName: 'Bob',
        ownerTrusted: false,
        borrowerId: aliceId,
        borrowerName: 'Alice',
      },
      {
        _id: first,
        status: 'approved',
        startDate: day(1),
        endDate: day(2),
        _creationTime: expect.any(Number),
        toolId,
        toolName: 'Cordless drill',
        ownerId: aliceId,
        ownerName: 'Alice',
        ownerTrusted: false,
        borrowerId: bobId,
        borrowerName: 'Bob',
      },
    ])
  })

  it('keeps loans whose tool was removed, with a null tool name', async () => {
    const { t, asAlice, asBob, asDana, toolId } = await setup()
    const loanId = await asBob.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) })
    await asAlice.mutation(api.loans.decline, { loanId })
    await asAlice.mutation(api.tools.remove, { toolId })
    expect(await t.run((ctx) => ctx.db.get('tools', toolId))).toBeNull()

    const { page } = await asDana.query(api.admin.allLoans, firstPage)
    expect(page).toHaveLength(1)
    expect(page[0]).toMatchObject({ _id: loanId, status: 'declined', toolId, toolName: null })
  })

  it('paginates', async () => {
    const { t, asDana, toolId } = await setup()
    const loanIds = await t.run(async (ctx) => {
      const tool = await ctx.db.get('tools', toolId)
      if (!tool) throw new Error('missing tool')
      const borrowerId = await ctx.db.insert('users', { clerkUserId: 'user_x', name: 'X' })
      const ids: Id<'loans'>[] = []
      for (let i = 0; i < 5; i++) {
        ids.push(
          await ctx.db.insert('loans', {
            toolId,
            ownerId: tool.ownerId,
            borrowerId,
            startDate: day(i),
            endDate: day(i + 1),
            status: 'returned',
          }),
        )
      }
      return ids
    })

    const one = await asDana.query(api.admin.allLoans, { paginationOpts: { numItems: 3, cursor: null } })
    expect(one.page.map((l) => l._id)).toEqual([loanIds[4], loanIds[3], loanIds[2]])
    expect(one.isDone).toBe(false)

    const two = await asDana.query(api.admin.allLoans, {
      paginationOpts: { numItems: 3, cursor: one.continueCursor },
    })
    expect(two.page.map((l) => l._id)).toEqual([loanIds[1], loanIds[0]])
    expect(two.isDone).toBe(true)
  })
})

describe('admin.setTrustedLender', () => {
  it('rejects signed-out callers', async () => {
    const { t } = await setup()
    const aliceId = await userId(t, alice.subject)
    await expect(
      t.mutation(api.admin.setTrustedLender, { userId: aliceId, trusted: true }),
    ).rejects.toThrow(/unauthorized/)
  })

  it('is forbidden for regular users, even on themselves', async () => {
    const { t, asAlice, asBob } = await setup()
    await asBob.mutation(api.users.store, {})
    const aliceId = await userId(t, alice.subject)
    await expect(
      asAlice.mutation(api.admin.setTrustedLender, { userId: aliceId, trusted: true }),
    ).rejects.toThrow(/forbidden/)
    await expect(
      asBob.mutation(api.admin.setTrustedLender, { userId: aliceId, trusted: true }),
    ).rejects.toThrow(/forbidden/)
    expect((await t.run((ctx) => ctx.db.get('users', aliceId)))?.trustedLender).toBeUndefined()
  })

  it('throws not_found for a user that no longer exists', async () => {
    const { t, asDana } = await setup()
    const goneId = await t.run(async (ctx) => {
      const id = await ctx.db.insert('users', { clerkUserId: 'user_gone', name: 'Gone' })
      await ctx.db.delete('users', id)
      return id
    })
    await expect(
      asDana.mutation(api.admin.setTrustedLender, { userId: goneId, trusted: true }),
    ).rejects.toThrow(/not_found/)
  })

  it('marks a lender trusted, shown in tools.get, loans.myRequests and admin.allLoans', async () => {
    const { t, asBob, asDana, toolId } = await setup()
    const aliceId = await userId(t, alice.subject)
    await asBob.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) })
    expect((await asBob.query(api.tools.get, { toolId }))?.ownerTrusted).toBe(false)

    await expect(
      asDana.mutation(api.admin.setTrustedLender, { userId: aliceId, trusted: true }),
    ).resolves.toBeNull()

    expect((await asBob.query(api.tools.get, { toolId }))?.ownerTrusted).toBe(true)
    expect((await asBob.query(api.loans.myRequests, {}))[0].ownerTrusted).toBe(true)
    expect((await asDana.query(api.admin.allLoans, firstPage)).page[0].ownerTrusted).toBe(true)

    // And it can be taken back.
    await asDana.mutation(api.admin.setTrustedLender, { userId: aliceId, trusted: false })
    expect((await asBob.query(api.tools.get, { toolId }))?.ownerTrusted).toBe(false)
  })

  it('survives the lender’s next users.store', async () => {
    const { t, asAlice, asDana } = await setup()
    const aliceId = await userId(t, alice.subject)
    await asDana.mutation(api.admin.setTrustedLender, { userId: aliceId, trusted: true })
    await asAlice.mutation(api.users.store, {})
    expect((await asAlice.query(api.users.me, {}))?.trustedLender).toBe(true)
  })
})
