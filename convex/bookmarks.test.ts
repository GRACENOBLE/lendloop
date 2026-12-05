// @vitest-environment edge-runtime
import { convexTest } from 'convex-test'
import { describe, expect, it } from 'vitest'
import { api } from './_generated/api'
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

const drill = {
  name: 'Cordless drill',
  category: 'power_tools' as const,
  condition: 'good' as const,
  description: 'Two batteries included.',
}
const rake = {
  name: 'Leaf rake',
  category: 'garden' as const,
  condition: 'fair' as const,
  description: 'A few bent tines.',
}

/** Alice lists a drill and a rake; Bob is the one bookmarking. */
async function setup() {
  const t = convexTest(schema, modules)
  const asAlice = t.withIdentity(alice)
  const asBob = t.withIdentity(bob)
  const drillId = await asAlice.mutation(api.tools.create, drill)
  const rakeId = await asAlice.mutation(api.tools.create, rake)
  return { t, asAlice, asBob, drillId, rakeId }
}

const bookmarkRows = (t: Awaited<ReturnType<typeof setup>>['t']) =>
  t.run((ctx) => ctx.db.query('bookmarks').collect())

describe('bookmarks.add', () => {
  it('requires sign-in', async () => {
    const { t, drillId } = await setup()
    await expect(t.mutation(api.bookmarks.add, { toolId: drillId })).rejects.toThrow(/unauthorized/)
    expect(await bookmarkRows(t)).toHaveLength(0)
  })

  it('bookmarks a tool for the caller, once however often it is called', async () => {
    const { t, asBob, drillId } = await setup()
    await asBob.mutation(api.bookmarks.add, { toolId: drillId })
    await asBob.mutation(api.bookmarks.add, { toolId: drillId })

    const rows = await bookmarkRows(t)
    expect(rows).toHaveLength(1)
    const bobId = await t.run(async (ctx) =>
      (await ctx.db.query('users').withIndex('by_clerk_user_id', (q) => q.eq('clerkUserId', 'user_bob')).unique())?._id,
    )
    expect(rows[0]).toMatchObject({ userId: bobId, toolId: drillId })
  })

  it('rejects a tool that no longer exists', async () => {
    const { t, asBob, drillId } = await setup()
    await t.run((ctx) => ctx.db.delete(drillId))
    await expect(asBob.mutation(api.bookmarks.add, { toolId: drillId })).rejects.toThrow(/not_found/)
  })
})

describe('bookmarks.remove', () => {
  it('requires sign-in', async () => {
    const { t, drillId } = await setup()
    await expect(t.mutation(api.bookmarks.remove, { toolId: drillId })).rejects.toThrow(/unauthorized/)
  })

  it("removes the caller's bookmark and leaves other people's", async () => {
    const { asAlice, asBob, drillId } = await setup()
    await asBob.mutation(api.bookmarks.add, { toolId: drillId })
    await asAlice.mutation(api.bookmarks.add, { toolId: drillId })

    await asBob.mutation(api.bookmarks.remove, { toolId: drillId })

    expect(await asBob.query(api.bookmarks.myBookmarkIds, {})).toEqual([])
    expect(await asAlice.query(api.bookmarks.myBookmarkIds, {})).toEqual([drillId])
  })

  it('does nothing when the tool is not bookmarked', async () => {
    const { t, asBob, drillId } = await setup()
    await asBob.mutation(api.bookmarks.remove, { toolId: drillId })
    expect(await bookmarkRows(t)).toHaveLength(0)
  })
})

describe('bookmarks.myBookmarkIds', () => {
  it('is empty when signed out', async () => {
    const { t } = await setup()
    expect(await t.query(api.bookmarks.myBookmarkIds, {})).toEqual([])
  })

  it("lists only the caller's bookmarked tool ids", async () => {
    const { asAlice, asBob, drillId, rakeId } = await setup()
    await asBob.mutation(api.bookmarks.add, { toolId: drillId })
    await asBob.mutation(api.bookmarks.add, { toolId: rakeId })
    await asAlice.mutation(api.bookmarks.add, { toolId: rakeId })

    expect(new Set(await asBob.query(api.bookmarks.myBookmarkIds, {}))).toEqual(new Set([drillId, rakeId]))
    expect(await asAlice.query(api.bookmarks.myBookmarkIds, {})).toEqual([rakeId])
  })
})

describe('bookmarks.myBookmarks', () => {
  it('is empty when signed out', async () => {
    const { t } = await setup()
    expect(await t.query(api.bookmarks.myBookmarks, {})).toEqual([])
  })

  it('lists bookmarked tools with availability, most recently bookmarked first', async () => {
    const { asBob, drillId, rakeId } = await setup()
    await asBob.mutation(api.bookmarks.add, { toolId: rakeId })
    await asBob.mutation(api.bookmarks.add, { toolId: drillId })

    const tools = await asBob.query(api.bookmarks.myBookmarks, {})
    expect(tools.map((tool) => tool.name)).toEqual(['Cordless drill', 'Leaf rake'])
    expect(tools[0]).toMatchObject({
      _id: drillId,
      category: 'power_tools',
      availability: 'available',
      isMine: false,
    })
  })

  it('skips tools that were deleted after being bookmarked', async () => {
    const { t, asBob, drillId, rakeId } = await setup()
    await asBob.mutation(api.bookmarks.add, { toolId: drillId })
    await asBob.mutation(api.bookmarks.add, { toolId: rakeId })
    await t.run((ctx) => ctx.db.delete(drillId))

    expect((await asBob.query(api.bookmarks.myBookmarks, {})).map((tool) => tool._id)).toEqual([rakeId])
  })
})
