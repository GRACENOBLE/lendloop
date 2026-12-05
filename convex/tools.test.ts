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

/** Makes the signed-in Bob an admin. */
async function makeBobAdmin({ t, asBob }: ReturnType<typeof setup>) {
  await asBob.mutation(api.users.store, {})
  await t.mutation(internal.users.setRole, { email: 'bob@example.com', role: 'admin' })
}

async function ownerOf(t: ReturnType<typeof setup>['t'], toolId: Id<'tools'>) {
  const tool = await t.run((ctx) => ctx.db.get('tools', toolId))
  if (!tool) throw new Error('tool missing')
  return tool.ownerId
}

function storeImage(t: ReturnType<typeof setup>['t']) {
  return t.run((ctx) => ctx.storage.store(new Blob(['img'])))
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

  it('rejects a photo that already belongs to another tool', async () => {
    const { t, asAlice, asBob } = setup()
    const imageId = await storeImage(t)
    await asAlice.mutation(api.tools.create, { ...drill, imageId })
    await expect(asBob.mutation(api.tools.create, { ...rake, imageId })).rejects.toThrow(/image is in use/)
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
    const garden = await t.query(api.tools.listPublic, { categories: ['garden'] })
    expect(garden.map((x) => x.name)).toEqual(['Leaf rake'])
    expect(await t.query(api.tools.listPublic, { categories: ['kitchen'] })).toEqual([])
  })

  it('filters by several categories at once, newest first', async () => {
    const { t, asAlice } = setup()
    await asAlice.mutation(api.tools.create, drill)
    await asAlice.mutation(api.tools.create, rake)
    await asAlice.mutation(api.tools.create, { ...rake, name: 'Camp stove', category: 'camping' })
    const found = await t.query(api.tools.listPublic, { categories: ['power_tools', 'camping'] })
    expect(found.map((x) => x.name)).toEqual(['Camp stove', 'Cordless drill'])
  })

  it('treats no categories as all of them', async () => {
    const { t, asAlice } = setup()
    await asAlice.mutation(api.tools.create, drill)
    await asAlice.mutation(api.tools.create, rake)
    expect(await t.query(api.tools.listPublic, { categories: [] })).toHaveLength(2)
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

  it('searches tool names', async () => {
    const { t, asAlice } = setup()
    await asAlice.mutation(api.tools.create, drill)
    await asAlice.mutation(api.tools.create, rake)
    const found = await t.query(api.tools.listPublic, { search: 'drill' })
    expect(found.map((x) => x.name)).toEqual(['Cordless drill'])
    expect(Object.keys(found[0]).sort()).toEqual(['_id', 'category', 'imageUrl', 'name'])
    expect(await t.query(api.tools.listPublic, { search: 'tent' })).toEqual([])
  })

  it('combines search with a category', async () => {
    const { t, asAlice } = setup()
    await asAlice.mutation(api.tools.create, drill)
    await asAlice.mutation(api.tools.create, { ...rake, name: 'Drill bit rake' })
    const found = await t.query(api.tools.listPublic, { search: 'drill', categories: ['garden'] })
    expect(found.map((x) => x.name)).toEqual(['Drill bit rake'])
  })

  it('combines search with several categories', async () => {
    const { t, asAlice } = setup()
    await asAlice.mutation(api.tools.create, drill)
    await asAlice.mutation(api.tools.create, { ...rake, name: 'Drill bit rake' })
    await asAlice.mutation(api.tools.create, { ...rake, name: 'Drill press stand', category: 'kitchen' })
    const found = await t.query(api.tools.listPublic, { search: 'drill', categories: ['garden', 'power_tools'] })
    expect(found.map((x) => x.name).sort()).toEqual(['Cordless drill', 'Drill bit rake'])
  })

  it('leaves tools on loan out of search results', async () => {
    const s = setup()
    const drillId = await s.asAlice.mutation(api.tools.create, drill)
    await lendDrill(s, drillId)
    expect(await s.t.query(api.tools.listPublic, { search: 'drill' })).toEqual([])
  })

  it('treats a blank search as no search', async () => {
    const { t, asAlice } = setup()
    await asAlice.mutation(api.tools.create, drill)
    await asAlice.mutation(api.tools.create, rake)
    expect((await t.query(api.tools.listPublic, { search: '   ' })).map((x) => x.name)).toEqual([
      'Leaf rake',
      'Cordless drill',
    ])
  })
})

describe('tools.publicCategoryCounts', () => {
  it('counts available tools per category, signed out', async () => {
    const s = setup()
    const drillId = await s.asAlice.mutation(api.tools.create, drill)
    await s.asAlice.mutation(api.tools.create, { ...drill, name: 'Jigsaw' })
    await s.asAlice.mutation(api.tools.create, rake)
    await lendDrill(s, drillId)

    expect(await s.t.query(api.tools.publicCategoryCounts, {})).toEqual({
      total: 2,
      byCategory: {
        power_tools: 1,
        hand_tools: 0,
        garden: 1,
        kitchen: 0,
        camping: 0,
        cleaning: 0,
        other: 0,
      },
    })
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
    expect((await asAlice.query(api.tools.list, { categories: ['power_tools'] })).map((x) => x.name)).toEqual([
      'Cordless drill',
    ])
  })

  it('filters by several categories at once, ignoring repeats', async () => {
    const { asAlice } = setup()
    await asAlice.mutation(api.tools.create, drill)
    await asAlice.mutation(api.tools.create, rake)
    await asAlice.mutation(api.tools.create, { ...rake, name: 'Camp stove', category: 'camping' })
    const found = await asAlice.query(api.tools.list, { categories: ['garden', 'power_tools', 'garden'] })
    expect(found.map((x) => x.name)).toEqual(['Leaf rake', 'Cordless drill'])
  })

  it('searches tool names, on loan or not', async () => {
    const s = setup()
    const drillId = await s.asAlice.mutation(api.tools.create, drill)
    await s.asAlice.mutation(api.tools.create, rake)
    await lendDrill(s, drillId)
    const found = await s.asBob.query(api.tools.list, { search: 'drill' })
    expect(found.map((x) => [x.name, x.availability])).toEqual([['Cordless drill', 'on_loan']])
    expect(await s.asBob.query(api.tools.list, { search: 'drill', categories: ['garden'] })).toEqual([])
  })
})

describe('tools.suggest', () => {
  it('suggests tools as the name is typed, matching the last word as a prefix', async () => {
    const { asAlice, asBob } = setup()
    await asAlice.mutation(api.tools.create, drill)
    await asAlice.mutation(api.tools.create, rake)
    const found = await asBob.query(api.tools.suggest, { search: 'cordless dri' })
    expect(found.map((x) => x.name)).toEqual(['Cordless drill'])
    expect(Object.keys(found[0]).sort()).toEqual(['_id', 'category', 'imageUrl', 'name'])
  })

  it('includes tools on loan, like the board', async () => {
    const s = setup()
    const drillId = await s.asAlice.mutation(api.tools.create, drill)
    await lendDrill(s, drillId)
    expect((await s.asBob.query(api.tools.suggest, { search: 'drill' })).map((x) => x.name)).toEqual([
      'Cordless drill',
    ])
  })

  it('suggests at most six', async () => {
    const { asAlice } = setup()
    for (let i = 0; i < 8; i++) await asAlice.mutation(api.tools.create, { ...drill, name: `Drill ${i}` })
    expect(await asAlice.query(api.tools.suggest, { search: 'drill' })).toHaveLength(6)
  })

  it('keeps to the picked categories', async () => {
    const { asAlice } = setup()
    await asAlice.mutation(api.tools.create, drill)
    await asAlice.mutation(api.tools.create, { ...rake, name: 'Drill bit rake' })
    const found = await asAlice.query(api.tools.suggest, { search: 'drill', categories: ['garden'] })
    expect(found.map((x) => x.name)).toEqual(['Drill bit rake'])
  })

  it('suggests nothing for a blank search', async () => {
    const { asAlice } = setup()
    await asAlice.mutation(api.tools.create, drill)
    expect(await asAlice.query(api.tools.suggest, { search: '   ' })).toEqual([])
  })

  it('suggests nothing when signed out', async () => {
    const { t, asAlice } = setup()
    await asAlice.mutation(api.tools.create, drill)
    expect(await t.query(api.tools.suggest, { search: 'drill' })).toEqual([])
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
      ownerTrusted: false,
      canRemove: false,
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
      canRemove: true,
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

describe('tools.get roles', () => {
  it('lets an admin remove any tool, and shows whether the owner is trusted', async () => {
    const { t, asAlice, asBob } = setup()
    const toolId = await asAlice.mutation(api.tools.create, drill)
    await asBob.mutation(api.users.store, {})
    await t.mutation(internal.users.setRole, { email: 'bob@example.com', role: 'admin' })
    expect(await asBob.query(api.tools.get, { toolId })).toMatchObject({ isMine: false, canRemove: true })

    const aliceId = await ownerOf(t, toolId)
    await asBob.mutation(api.users.setTrustedLender, { userId: aliceId, trusted: true })
    expect((await asBob.query(api.tools.get, { toolId }))?.ownerTrusted).toBe(true)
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

describe('tools.update', () => {
  const edit = {
    name: '  Hammer drill ',
    category: 'hand_tools' as const,
    condition: 'worn' as const,
    description: ' Now with a case. ',
  }

  it('lets the owner change every field, trimmed', async () => {
    const { t, asAlice } = setup()
    const toolId = await asAlice.mutation(api.tools.create, drill)
    await asAlice.mutation(api.tools.update, { toolId, ...edit })
    expect(await t.run((ctx) => ctx.db.get('tools', toolId))).toMatchObject({
      name: 'Hammer drill',
      category: 'hand_tools',
      condition: 'worn',
      description: 'Now with a case.',
    })
  })

  it('is forbidden to other users, admins included', async () => {
    const setupResult = setup()
    const { t, asAlice, asBob } = setupResult
    const toolId = await asAlice.mutation(api.tools.create, drill)
    await expect(asBob.mutation(api.tools.update, { toolId, ...edit })).rejects.toThrow(
      'only the owner can edit this listing',
    )
    await makeBobAdmin(setupResult)
    await expect(asBob.mutation(api.tools.update, { toolId, ...edit })).rejects.toThrow(
      'only the owner can edit this listing',
    )
    expect((await t.run((ctx) => ctx.db.get('tools', toolId)))?.name).toBe('Cordless drill')
  })

  it('requires sign-in, and throws not_found for a missing tool', async () => {
    const { t, asAlice } = setup()
    const toolId = await asAlice.mutation(api.tools.create, drill)
    await expect(t.mutation(api.tools.update, { toolId, ...edit })).rejects.toThrow('missing or invalid token')
    await t.run((ctx) => ctx.db.delete('tools', toolId))
    await expect(asAlice.mutation(api.tools.update, { toolId, ...edit })).rejects.toThrow('tool not found')
  })

  it('checks the same lengths as create', async () => {
    const { asAlice } = setup()
    const toolId = await asAlice.mutation(api.tools.create, drill)
    await expect(asAlice.mutation(api.tools.update, { toolId, ...edit, name: ' ' })).rejects.toThrow(
      /invalid_argument/,
    )
    await expect(
      asAlice.mutation(api.tools.update, { toolId, ...edit, description: 'x'.repeat(281) }),
    ).rejects.toThrow(/invalid_argument/)
  })

  it('keeps the photo when imageId is left out, and deletes the old file when it is replaced or removed', async () => {
    const { t, asAlice } = setup()
    const first = await storeImage(t)
    const toolId = await asAlice.mutation(api.tools.create, { ...drill, imageId: first })

    await asAlice.mutation(api.tools.update, { toolId, ...edit })
    expect((await t.run((ctx) => ctx.db.get('tools', toolId)))?.imageId).toBe(first)

    const second = await storeImage(t)
    await asAlice.mutation(api.tools.update, { toolId, ...edit, imageId: second })
    expect((await t.run((ctx) => ctx.db.get('tools', toolId)))?.imageId).toBe(second)
    expect(await t.run((ctx) => ctx.db.system.get('_storage', first))).toBeNull()

    await asAlice.mutation(api.tools.update, { toolId, ...edit, imageId: null })
    expect((await t.run((ctx) => ctx.db.get('tools', toolId)))?.imageId).toBeUndefined()
    expect(await t.run((ctx) => ctx.db.system.get('_storage', second))).toBeNull()
  })

  it('rejects a photo that belongs to another tool', async () => {
    const { t, asAlice, asBob } = setup()
    const imageId = await storeImage(t)
    await asBob.mutation(api.tools.create, { ...rake, imageId })
    const toolId = await asAlice.mutation(api.tools.create, drill)
    await expect(asAlice.mutation(api.tools.update, { toolId, ...edit, imageId })).rejects.toThrow(
      /image is in use/,
    )
  })
})

describe('tools.remove', () => {
  it('lets the owner remove their tool, with its requests, bookmarks and photo', async () => {
    const { t, asAlice, asBob } = setup()
    const imageId = await storeImage(t)
    const toolId = await asAlice.mutation(api.tools.create, { ...drill, imageId })
    const keepId = await asAlice.mutation(api.tools.create, rake)
    await asBob.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) })
    await asBob.mutation(api.bookmarks.add, { toolId })
    await asBob.mutation(api.bookmarks.add, { toolId: keepId })

    await asAlice.mutation(api.tools.remove, { toolId })

    const left = await t.run(async (ctx) => ({
      tool: await ctx.db.get('tools', toolId),
      loans: await ctx.db.query('loans').collect(),
      bookmarks: await ctx.db.query('bookmarks').collect(),
      image: await ctx.db.system.get('_storage', imageId),
    }))
    expect(left.tool).toBeNull()
    expect(left.loans).toEqual([])
    expect(left.bookmarks.map((b) => b.toolId)).toEqual([keepId])
    expect(left.image).toBeNull()
  })

  it('keeps the owner from removing a tool while it is on loan', async () => {
    const ctx = setup()
    const toolId = await ctx.asAlice.mutation(api.tools.create, drill)
    await lendDrill(ctx, toolId)
    await expect(ctx.asAlice.mutation(api.tools.remove, { toolId })).rejects.toThrow(/on loan/)
  })

  it('is forbidden to other plain users', async () => {
    const { t, asAlice, asBob } = setup()
    const toolId = await asAlice.mutation(api.tools.create, drill)
    await expect(asBob.mutation(api.tools.remove, { toolId })).rejects.toThrow(
      'only the owner or an admin can remove this listing',
    )
    expect(await t.run((ctx) => ctx.db.get('tools', toolId))).not.toBeNull()
  })

  it('lets an admin remove anyone’s tool, even on loan', async () => {
    const ctx = setup()
    const toolId = await ctx.asAlice.mutation(api.tools.create, drill)
    await lendDrill(ctx, toolId)
    await makeBobAdmin(ctx)
    await ctx.asBob.mutation(api.tools.remove, { toolId })
    expect(await ctx.t.run((c) => c.db.get('tools', toolId))).toBeNull()
    expect(await ctx.t.run((c) => c.db.query('loans').collect())).toEqual([])
  })

  it('requires sign-in, and throws not_found for a missing tool', async () => {
    const { t, asAlice } = setup()
    const toolId = await asAlice.mutation(api.tools.create, drill)
    await expect(t.mutation(api.tools.remove, { toolId })).rejects.toThrow('missing or invalid token')
    await asAlice.mutation(api.tools.remove, { toolId })
    await expect(asAlice.mutation(api.tools.remove, { toolId })).rejects.toThrow('tool not found')
  })
})
