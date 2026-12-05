// @vitest-environment edge-runtime
import { convexTest } from 'convex-test'
import { describe, expect, it } from 'vitest'
import { api } from './_generated/api'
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

/** `YYYY-MM-DD` for today in UTC plus `offset` days. */
function day(offset: number) {
  return new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)
}

function setup() {
  const t = convexTest(schema, modules)
  return { t, asAlice: t.withIdentity(alice), asBob: t.withIdentity(bob) }
}

/** Alice lends her drill to Bob: request + approve. Returns the loan id. */
async function lendDrill(
  { asAlice, asBob }: ReturnType<typeof setup>,
  toolId: Id<'tools'>,
) {
  const loanId = await asBob.mutation(api.loans.request, { toolId, startDate: day(0), endDate: day(3) })
  await asAlice.mutation(api.loans.approve, { loanId })
  return loanId
}

describe('tools.create', () => {
  it('creates a tool owned by the caller with trimmed fields', async () => {
    const { t, asAlice } = setup()
    const toolId = await asAlice.mutation(api.tools.create, {
      ...drill,
      name: '  Cordless drill  ',
      description: '  Two batteries included.  ',
    })
    const { tool, owner } = await t.run(async (ctx) => {
      const tool = await ctx.db.get('tools', toolId)
      return { tool, owner: tool && (await ctx.db.get('users', tool.ownerId)) }
    })
    expect(tool).toMatchObject({ ...drill, name: 'Cordless drill', description: 'Two batteries included.' })
    expect(owner?.clerkUserId).toBe('user_alice')
  })

  it('rejects signed-out callers', async () => {
    const { t } = setup()
    await expect(t.mutation(api.tools.create, drill)).rejects.toThrow()
  })

  it.each([
    ['blank name', { name: '   ' }],
    ['name over 80 chars', { name: 'x'.repeat(81) }],
    ['blank description', { description: ' ' }],
    ['description over 280 chars', { description: 'x'.repeat(281) }],
  ])('rejects a %s', async (_label, override) => {
    const { asAlice } = setup()
    await expect(asAlice.mutation(api.tools.create, { ...drill, ...override })).rejects.toThrow(
      /invalid_argument/,
    )
  })

  it('accepts names and descriptions at the length limits', async () => {
    const { asAlice } = setup()
    await expect(
      asAlice.mutation(api.tools.create, { ...drill, name: 'x'.repeat(80), description: 'y'.repeat(280) }),
    ).resolves.toEqual(expect.any(String))
  })

  it('stores an image that exists and serves its URL', async () => {
    const { t, asAlice } = setup()
    const imageId = await t.run((ctx) => ctx.storage.store(new Blob(['img'])))
    const toolId = await asAlice.mutation(api.tools.create, { ...drill, imageId })
    expect((await asAlice.query(api.tools.get, { toolId }))?.imageUrl).toEqual(expect.any(String))
  })

  it('rejects an imageId for a file that does not exist', async () => {
    const { t, asAlice } = setup()
    const imageId = await t.run(async (ctx) => {
      const id = await ctx.storage.store(new Blob(['img']))
      await ctx.storage.delete(id)
      return id
    })
    await expect(asAlice.mutation(api.tools.create, { ...drill, imageId })).rejects.toThrow(
      /invalid_argument/,
    )
  })
})

describe('tools.listPublic', () => {
  it('works signed out and returns only id, name, category and imageUrl', async () => {
    const { t, asAlice } = setup()
    await asAlice.mutation(api.tools.create, drill)

    const tools = await t.query(api.tools.listPublic, {})
    expect(tools).toHaveLength(1)
    expect(Object.keys(tools[0]).sort()).toEqual(['_id', 'category', 'imageUrl', 'name'])
    expect(tools[0]).toMatchObject({ name: 'Cordless drill', category: 'power_tools', imageUrl: null })
    // Nothing about the owner leaks.
    expect(JSON.stringify(tools)).not.toMatch(/alice|ownerId|Two batteries/i)
  })

  it('returns newest first', async () => {
    const { t, asAlice } = setup()
    await asAlice.mutation(api.tools.create, drill)
    await asAlice.mutation(api.tools.create, rake)
    expect((await t.query(api.tools.listPublic, {})).map((x) => x.name)).toEqual([
      'Leaf rake',
      'Cordless drill',
    ])
  })

  it('excludes tools that are on loan', async () => {
    const s = setup()
    const drillId = await s.asAlice.mutation(api.tools.create, drill)
    await s.asAlice.mutation(api.tools.create, rake)
    await lendDrill(s, drillId)
    expect((await s.t.query(api.tools.listPublic, {})).map((x) => x.name)).toEqual(['Leaf rake'])
  })

  it('filters by category', async () => {
    const { t, asAlice } = setup()
    await asAlice.mutation(api.tools.create, drill)
    await asAlice.mutation(api.tools.create, rake)
    const garden = await t.query(api.tools.listPublic, { category: 'garden' })
    expect(garden.map((x) => x.name)).toEqual(['Leaf rake'])
    expect(await t.query(api.tools.listPublic, { category: 'kitchen' })).toEqual([])
  })

  it('returns at most 60 tools', async () => {
    const { t } = setup()
    await t.run(async (ctx) => {
      const ownerId = await ctx.db.insert('users', { clerkUserId: 'user_x', name: 'X' })
      for (let i = 0; i < 65; i++) await ctx.db.insert('tools', { ...drill, ownerId, name: `Tool ${i}` })
    })
    const tools = await t.query(api.tools.listPublic, {})
    expect(tools).toHaveLength(60)
    expect(tools[0].name).toBe('Tool 64')
  })
})

describe('tools.list', () => {
  it('returns [] when signed out', async () => {
    const { t, asAlice } = setup()
    await asAlice.mutation(api.tools.create, drill)
    expect(await t.query(api.tools.list, {})).toEqual([])
  })

  it('returns all tools with availability and isMine, without owner details', async () => {
    const s = setup()
    const drillId = await s.asAlice.mutation(api.tools.create, drill)
    await s.asAlice.mutation(api.tools.create, rake)
    await lendDrill(s, drillId)

    const forBob = await s.asBob.query(api.tools.list, {})
    expect(forBob).toEqual([
      {
        _id: expect.any(String),
        ...rake,
        imageUrl: null,
        availability: 'available',
        isMine: false,
      },
      {
        _id: drillId,
        ...drill,
        imageUrl: null,
        availability: 'on_loan',
        isMine: false,
      },
    ])
    expect((await s.asAlice.query(api.tools.list, {})).every((x) => x.isMine)).toBe(true)
  })

  it('works for a signed-in caller without a user row yet', async () => {
    const { t, asAlice } = setup()
    await asAlice.mutation(api.tools.create, drill)
    const tools = await t.withIdentity({ ...alice, subject: 'user_new' }).query(api.tools.list, {})
    expect(tools).toHaveLength(1)
    expect(tools[0].isMine).toBe(false)
  })

  it('filters by category', async () => {
    const { asAlice } = setup()
    await asAlice.mutation(api.tools.create, drill)
    await asAlice.mutation(api.tools.create, rake)
    expect((await asAlice.query(api.tools.list, { category: 'power_tools' })).map((x) => x.name)).toEqual([
      'Cordless drill',
    ])
  })
})

describe('tools.get', () => {
  it('returns null when signed out', async () => {
    const { t, asAlice } = setup()
    const toolId = await asAlice.mutation(api.tools.create, drill)
    expect(await t.query(api.tools.get, { toolId })).toBeNull()
  })

  it('returns null for a tool that no longer exists', async () => {
    const { t, asAlice } = setup()
    const toolId = await asAlice.mutation(api.tools.create, drill)
    await t.run((ctx) => ctx.db.delete('tools', toolId))
    expect(await asAlice.query(api.tools.get, { toolId })).toBeNull()
  })

  it('returns the tool with owner name and the caller’s pending request', async () => {
    const { asAlice, asBob } = setup()
    const toolId = await asAlice.mutation(api.tools.create, drill)

    expect(await asBob.query(api.tools.get, { toolId })).toEqual({
      _id: toolId,
      ...drill,
      imageUrl: null,
      availability: 'available',
      isMine: false,
      ownerName: 'Alice',
      myPendingRequest: null,
    })

    const loanId = await asBob.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) })
    expect((await asBob.query(api.tools.get, { toolId }))?.myPendingRequest).toEqual({
      _id: loanId,
      startDate: day(1),
      endDate: day(2),
    })
    // The owner sees their own tool, and Bob's request is not "theirs".
    expect(await asAlice.query(api.tools.get, { toolId })).toMatchObject({
      isMine: true,
      myPendingRequest: null,
    })
  })

  it('clears myPendingRequest once the request is decided', async () => {
    const { asAlice, asBob } = setup()
    const toolId = await asAlice.mutation(api.tools.create, drill)
    const loanId = await asBob.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) })
    await asAlice.mutation(api.loans.decline, { loanId })
    expect((await asBob.query(api.tools.get, { toolId }))?.myPendingRequest).toBeNull()
  })
})

describe('tools.myListings', () => {
  it('returns [] when signed out or without a user row', async () => {
    const { t } = setup()
    expect(await t.query(api.tools.myListings, {})).toEqual([])
    expect(await t.withIdentity(alice).query(api.tools.myListings, {})).toEqual([])
  })

  it('returns only the caller’s tools with their pending request counts', async () => {
    const { asAlice, asBob } = setup()
    const drillId = await asAlice.mutation(api.tools.create, drill)
    await asAlice.mutation(api.tools.create, rake)
    await asBob.mutation(api.tools.create, { ...drill, name: 'Bob’s drill' })
    await asBob.mutation(api.loans.request, { toolId: drillId, startDate: day(1), endDate: day(2) })

    const mine = await asAlice.query(api.tools.myListings, {})
    expect(mine.map((x) => [x.name, x.pendingRequestCount, x.isMine, x.availability])).toEqual([
      ['Leaf rake', 0, true, 'available'],
      ['Cordless drill', 1, true, 'available'],
    ])
  })
})
