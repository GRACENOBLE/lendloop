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
const dana = { ...alice, subject: 'user_dana', email: 'dana@example.com', name: 'Dana' }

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
  return { t, asAlice: t.withIdentity(alice), asBob: t.withIdentity(bob), asDana: t.withIdentity(dana) }
}

/** Stores Dana and makes her an admin, the way an operator would from the CLI. */
async function makeDanaAdmin({ t, asDana }: ReturnType<typeof setup>) {
  await asDana.mutation(api.users.store, {})
  await t.mutation(internal.admin.setRole, { clerkUserId: dana.subject, role: 'admin' })
}

function storeImage(t: ReturnType<typeof convexTest>) {
  return t.run((ctx) => ctx.storage.store(new Blob(['img'])))
}

function imageExists(t: ReturnType<typeof convexTest>, imageId: Id<'_storage'>) {
  return t.run(async (ctx) => (await ctx.db.system.get('_storage', imageId)) !== null)
}

/** Inserts `count` drills named Tool 0 … Tool <count - 1>, oldest first, owned by a stand-in user. */
function insertTools(t: ReturnType<typeof convexTest>, count: number) {
  return t.run(async (ctx) => {
    const ownerId = await ctx.db.insert('users', { clerkUserId: 'user_x', name: 'X' })
    for (let i = 0; i < count; i++) await ctx.db.insert('tools', { ...drill, ownerId, name: `Tool ${i}` })
  })
}

/** Inserts `count` tools named `<prefix> 0` … oldest first, each out on an approved loan. */
function insertToolsOnLoan(t: ReturnType<typeof convexTest>, count: number, tool: typeof drill | typeof rake, prefix: string) {
  return t.run(async (ctx) => {
    const ownerId = await ctx.db.insert('users', { clerkUserId: `user_${prefix}`, name: prefix })
    for (let i = 0; i < count; i++) {
      const toolId = await ctx.db.insert('tools', { ...tool, ownerId, name: `${prefix} ${i}` })
      await ctx.db.insert('loans', {
        toolId,
        ownerId,
        borrowerId: ownerId,
        startDate: day(0),
        endDate: day(3),
        status: 'approved',
      })
    }
  })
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

  it("rejects a photo already used by someone else's tool", async () => {
    const { t, asAlice, asBob } = setup()
    const imageId = await storeImage(t)
    await asAlice.mutation(api.tools.create, { ...drill, imageId })
    await expect(asBob.mutation(api.tools.create, { ...rake, imageId })).rejects.toThrow(
      /image is already in use/,
    )
    expect(await t.run((ctx) => ctx.db.query('tools').collect())).toHaveLength(1)
  })

  it("rejects a photo already used by the caller's other tool", async () => {
    const { t, asAlice } = setup()
    const imageId = await storeImage(t)
    await asAlice.mutation(api.tools.create, { ...drill, imageId })
    await expect(asAlice.mutation(api.tools.create, { ...rake, imageId })).rejects.toThrow(/invalid_argument/)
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

  it('returns at most `limit` tools, newest first, for the "Load more" button', async () => {
    const { t } = setup()
    await insertTools(t, 10)
    expect((await t.query(api.tools.listPublic, { limit: 3 })).map((x) => x.name)).toEqual([
      'Tool 9',
      'Tool 8',
      'Tool 7',
    ])
    expect(await t.query(api.tools.listPublic, { limit: 25 })).toHaveLength(10)
  })

  it('fills `limit` past tools that are on loan', async () => {
    const s = setup()
    const drillId = await s.asAlice.mutation(api.tools.create, drill)
    await s.asAlice.mutation(api.tools.create, rake)
    await s.asAlice.mutation(api.tools.create, { ...rake, name: 'Hedge trimmer' })
    await lendDrill(s, drillId)
    // Newest first: Hedge trimmer, Leaf rake, then the drill, which is on loan.
    expect((await s.t.query(api.tools.listPublic, { limit: 2 })).map((x) => x.name)).toEqual([
      'Hedge trimmer',
      'Leaf rake',
    ])
  })

  it('reads past any number of tools on loan to fill `limit`, so a short page means there are no more', async () => {
    const { t, asAlice } = setup()
    await asAlice.mutation(api.tools.create, drill)
    await asAlice.mutation(api.tools.create, rake)
    await insertToolsOnLoan(t, 40, drill, 'Lent drill')
    expect((await t.query(api.tools.listPublic, { limit: 2 })).map((x) => x.name)).toEqual([
      'Leaf rake',
      'Cordless drill',
    ])
    expect((await t.query(api.tools.listPublic, { limit: 2, categories: ['power_tools', 'garden'] })).map((x) => x.name)).toEqual([
      'Leaf rake',
      'Cordless drill',
    ])
    expect((await t.query(api.tools.listPublic, { limit: 1, search: 'drill' })).map((x) => x.name)).toEqual([
      'Cordless drill',
    ])
  })

  it('keeps `limit` between 1 and 500, in whole tools', async () => {
    const { t } = setup()
    await insertTools(t, 501)
    expect(await t.query(api.tools.listPublic, { limit: 0 })).toHaveLength(1)
    expect(await t.query(api.tools.listPublic, { limit: 2.7 })).toHaveLength(2)
    expect(await t.query(api.tools.listPublic, { limit: Number.NaN })).toHaveLength(60)
    expect(await t.query(api.tools.listPublic, { limit: 1000 })).toHaveLength(500)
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

  it('returns at most `limit` tools, newest first, or 100 without one', async () => {
    const { t, asAlice } = setup()
    await insertTools(t, 105)
    expect((await asAlice.query(api.tools.list, { limit: 2 })).map((x) => x.name)).toEqual(['Tool 104', 'Tool 103'])
    expect(await asAlice.query(api.tools.list, {})).toHaveLength(100)
    expect(await asAlice.query(api.tools.list, { limit: 0 })).toHaveLength(1)
    expect(await asAlice.query(api.tools.list, { limit: 1000 })).toHaveLength(105)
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

describe('tools.suggestPublic', () => {
  it('suggests tools to signed-out visitors as the name is typed, with only public fields', async () => {
    const { t, asAlice } = setup()
    await asAlice.mutation(api.tools.create, drill)
    await asAlice.mutation(api.tools.create, rake)
    const found = await t.query(api.tools.suggestPublic, { search: 'cordless dri' })
    expect(found.map((x) => x.name)).toEqual(['Cordless drill'])
    expect(Object.keys(found[0]).sort()).toEqual(['_id', 'category', 'imageUrl', 'name'])
  })

  it('leaves out tools on loan, like the public feed', async () => {
    const s = setup()
    const drillId = await s.asAlice.mutation(api.tools.create, drill)
    await s.asAlice.mutation(api.tools.create, { ...drill, name: 'Hammer drill' })
    await lendDrill(s, drillId)
    expect((await s.t.query(api.tools.suggestPublic, { search: 'drill' })).map((x) => x.name)).toEqual(['Hammer drill'])
  })

  it('reads past any number of matches on loan to find available ones', async () => {
    const { t, asAlice } = setup()
    await asAlice.mutation(api.tools.create, drill)
    await insertToolsOnLoan(t, 40, drill, 'Lent drill')
    expect((await t.query(api.tools.suggestPublic, { search: 'drill' })).map((x) => x.name)).toEqual(['Cordless drill'])
  })

  it('suggests at most six, within the picked categories, and nothing for a blank search', async () => {
    const { t, asAlice } = setup()
    for (let i = 0; i < 8; i++) await asAlice.mutation(api.tools.create, { ...drill, name: `Drill ${i}` })
    await asAlice.mutation(api.tools.create, { ...rake, name: 'Drill bit rake' })
    expect(await t.query(api.tools.suggestPublic, { search: 'drill' })).toHaveLength(6)
    const garden = await t.query(api.tools.suggestPublic, { search: 'drill', categories: ['garden'] })
    expect(garden.map((x) => x.name)).toEqual(['Drill bit rake'])
    expect(await t.query(api.tools.suggestPublic, { search: '  ' })).toEqual([])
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
      myPendingRequest: null,
      canEdit: false,
      canRemove: false,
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

describe('tools.get permissions', () => {
  it('lets the owner edit and remove; other neighbors neither', async () => {
    const { asAlice, asBob } = setup()
    const toolId = await asAlice.mutation(api.tools.create, drill)
    expect(await asAlice.query(api.tools.get, { toolId })).toMatchObject({ canEdit: true, canRemove: true })
    expect(await asBob.query(api.tools.get, { toolId })).toMatchObject({ canEdit: false, canRemove: false })
  })

  it('lets an admin remove but not edit someone else’s listing', async () => {
    const s = setup()
    await makeDanaAdmin(s)
    const toolId = await s.asAlice.mutation(api.tools.create, drill)
    expect(await s.asDana.query(api.tools.get, { toolId })).toMatchObject({ canEdit: false, canRemove: true })
  })

  it('gives a signed-in caller without a user row no permissions', async () => {
    const { t, asAlice } = setup()
    const toolId = await asAlice.mutation(api.tools.create, drill)
    expect(
      await t.withIdentity({ ...alice, subject: 'user_new' }).query(api.tools.get, { toolId }),
    ).toMatchObject({ canEdit: false, canRemove: false })
  })
})

describe('tools.update', () => {
  const edits = {
    name: '  Hammer drill  ',
    category: 'hand_tools' as const,
    condition: 'worn' as const,
    description: '  One battery left.  ',
  }

  it('lets the owner change every field, trimmed', async () => {
    const { t, asAlice } = setup()
    const toolId = await asAlice.mutation(api.tools.create, drill)
    await expect(asAlice.mutation(api.tools.update, { toolId, ...edits })).resolves.toBeNull()
    expect(await t.run((ctx) => ctx.db.get('tools', toolId))).toMatchObject({
      name: 'Hammer drill',
      category: 'hand_tools',
      condition: 'worn',
      description: 'One battery left.',
    })
  })

  it('rejects signed-out callers', async () => {
    const { t, asAlice } = setup()
    const toolId = await asAlice.mutation(api.tools.create, drill)
    await expect(t.mutation(api.tools.update, { toolId, ...edits })).rejects.toThrow(/unauthorized/)
  })

  it('throws not_found for a tool that no longer exists', async () => {
    const { t, asAlice } = setup()
    const toolId = await asAlice.mutation(api.tools.create, drill)
    await t.run((ctx) => ctx.db.delete('tools', toolId))
    await expect(asAlice.mutation(api.tools.update, { toolId, ...edits })).rejects.toThrow(/not_found/)
  })

  it('is forbidden for another neighbor', async () => {
    const { t, asAlice, asBob } = setup()
    const toolId = await asAlice.mutation(api.tools.create, drill)
    await expect(asBob.mutation(api.tools.update, { toolId, ...edits })).rejects.toThrow(/forbidden/)
    expect((await t.run((ctx) => ctx.db.get('tools', toolId)))?.name).toBe('Cordless drill')
  })

  it('is forbidden for an admin on someone else’s listing', async () => {
    const s = setup()
    await makeDanaAdmin(s)
    const toolId = await s.asAlice.mutation(api.tools.create, drill)
    await expect(s.asDana.mutation(api.tools.update, { toolId, ...edits })).rejects.toThrow(/forbidden/)
    expect((await s.t.run((ctx) => ctx.db.get('tools', toolId)))?.name).toBe('Cordless drill')
  })

  it.each([
    ['blank name', { name: '   ' }],
    ['name over 80 chars', { name: 'x'.repeat(81) }],
    ['blank description', { description: ' ' }],
    ['description over 280 chars', { description: 'x'.repeat(281) }],
  ])('rejects a %s', async (_label, override) => {
    const { asAlice } = setup()
    const toolId = await asAlice.mutation(api.tools.create, drill)
    await expect(asAlice.mutation(api.tools.update, { toolId, ...drill, ...override })).rejects.toThrow(
      /invalid_argument/,
    )
  })

  it('keeps the photo when imageId is left out', async () => {
    const { t, asAlice } = setup()
    const imageId = await storeImage(t)
    const toolId = await asAlice.mutation(api.tools.create, { ...drill, imageId })
    await asAlice.mutation(api.tools.update, { toolId, ...edits })
    expect((await t.run((ctx) => ctx.db.get('tools', toolId)))?.imageId).toBe(imageId)
    expect(await imageExists(t, imageId)).toBe(true)
  })

  it('replaces the photo and deletes the old file', async () => {
    const { t, asAlice } = setup()
    const oldImage = await storeImage(t)
    const newImage = await storeImage(t)
    const toolId = await asAlice.mutation(api.tools.create, { ...drill, imageId: oldImage })
    await asAlice.mutation(api.tools.update, { toolId, ...drill, imageId: newImage })
    expect((await t.run((ctx) => ctx.db.get('tools', toolId)))?.imageId).toBe(newImage)
    expect(await imageExists(t, oldImage)).toBe(false)
    expect(await imageExists(t, newImage)).toBe(true)
  })

  it('adds a photo to a tool that had none', async () => {
    const { t, asAlice } = setup()
    const imageId = await storeImage(t)
    const toolId = await asAlice.mutation(api.tools.create, drill)
    await asAlice.mutation(api.tools.update, { toolId, ...drill, imageId })
    expect((await asAlice.query(api.tools.get, { toolId }))?.imageUrl).toEqual(expect.any(String))
  })

  it('keeps the file when the same photo is sent again', async () => {
    const { t, asAlice } = setup()
    const imageId = await storeImage(t)
    const toolId = await asAlice.mutation(api.tools.create, { ...drill, imageId })
    await asAlice.mutation(api.tools.update, { toolId, ...drill, imageId })
    expect((await t.run((ctx) => ctx.db.get('tools', toolId)))?.imageId).toBe(imageId)
    expect(await imageExists(t, imageId)).toBe(true)
  })

  it('removes the photo with imageId null and deletes the file', async () => {
    const { t, asAlice } = setup()
    const imageId = await storeImage(t)
    const toolId = await asAlice.mutation(api.tools.create, { ...drill, imageId })
    await asAlice.mutation(api.tools.update, { toolId, ...drill, imageId: null })
    expect((await t.run((ctx) => ctx.db.get('tools', toolId)))?.imageId).toBeUndefined()
    expect(await imageExists(t, imageId)).toBe(false)
    expect((await asAlice.query(api.tools.get, { toolId }))?.imageUrl).toBeNull()
  })

  it('rejects an imageId for a file that does not exist and keeps the old photo', async () => {
    const { t, asAlice } = setup()
    const oldImage = await storeImage(t)
    const toolId = await asAlice.mutation(api.tools.create, { ...drill, imageId: oldImage })
    const gone = await t.run(async (ctx) => {
      const id = await ctx.storage.store(new Blob(['img']))
      await ctx.storage.delete(id)
      return id
    })
    await expect(asAlice.mutation(api.tools.update, { toolId, ...drill, imageId: gone })).rejects.toThrow(
      /invalid_argument/,
    )
    expect((await t.run((ctx) => ctx.db.get('tools', toolId)))?.imageId).toBe(oldImage)
    expect(await imageExists(t, oldImage)).toBe(true)
  })

  it("rejects a photo already used by someone else's tool and keeps both photos", async () => {
    const { t, asAlice, asBob } = setup()
    const alicesImage = await storeImage(t)
    const bobsImage = await storeImage(t)
    await asAlice.mutation(api.tools.create, { ...drill, imageId: alicesImage })
    const bobsTool = await asBob.mutation(api.tools.create, { ...rake, imageId: bobsImage })
    await expect(
      asBob.mutation(api.tools.update, { toolId: bobsTool, ...rake, imageId: alicesImage }),
    ).rejects.toThrow(/image is already in use/)
    expect((await t.run((ctx) => ctx.db.get('tools', bobsTool)))?.imageId).toBe(bobsImage)
    expect(await imageExists(t, alicesImage)).toBe(true)
    expect(await imageExists(t, bobsImage)).toBe(true)
  })

  it('still accepts the tool’s own current photo', async () => {
    const { t, asAlice } = setup()
    const imageId = await storeImage(t)
    const toolId = await asAlice.mutation(api.tools.create, { ...drill, imageId })
    await expect(
      asAlice.mutation(api.tools.update, { toolId, ...edits, imageId }),
    ).resolves.toBeNull()
    expect((await t.run((ctx) => ctx.db.get('tools', toolId)))?.imageId).toBe(imageId)
    expect(await imageExists(t, imageId)).toBe(true)
  })
})

describe('photos shared before one-listing-per-photo', () => {
  /** Alice's drill and Bob's rake share one photo, as tools.create allowed before by_image. */
  async function sharedPhoto() {
    const s = setup()
    const imageId = await storeImage(s.t)
    const aliceTool = await s.asAlice.mutation(api.tools.create, { ...drill, imageId })
    const bobTool = await s.asBob.mutation(api.tools.create, rake)
    await s.t.run((ctx) => ctx.db.patch('tools', bobTool, { imageId }))
    return { ...s, imageId, aliceTool, bobTool }
  }

  it('keeps the photo when one of the listings is removed', async () => {
    const { t, asBob, asAlice, imageId, aliceTool, bobTool } = await sharedPhoto()
    await asBob.mutation(api.tools.remove, { toolId: bobTool })
    expect(await imageExists(t, imageId)).toBe(true)
    expect((await asAlice.query(api.tools.get, { toolId: aliceTool }))?.imageUrl).not.toBeNull()
  })

  it('keeps the photo when one of the listings drops or replaces it', async () => {
    const { t, asBob, imageId, bobTool } = await sharedPhoto()
    await asBob.mutation(api.tools.update, { toolId: bobTool, ...rake, imageId: null })
    expect(await imageExists(t, imageId)).toBe(true)
    await t.run((ctx) => ctx.db.patch('tools', bobTool, { imageId }))
    await asBob.mutation(api.tools.update, { toolId: bobTool, ...rake, imageId: await storeImage(t) })
    expect(await imageExists(t, imageId)).toBe(true)
  })

  it('deletes the photo once the last listing using it lets go', async () => {
    const { t, asAlice, asBob, imageId, aliceTool, bobTool } = await sharedPhoto()
    await asBob.mutation(api.tools.remove, { toolId: bobTool })
    await asAlice.mutation(api.tools.remove, { toolId: aliceTool })
    expect(await imageExists(t, imageId)).toBe(false)
  })
})

describe('tools.remove', () => {
  it('rejects signed-out callers', async () => {
    const { t, asAlice } = setup()
    const toolId = await asAlice.mutation(api.tools.create, drill)
    await expect(t.mutation(api.tools.remove, { toolId })).rejects.toThrow(/unauthorized/)
  })

  it('throws not_found for a tool that no longer exists', async () => {
    const { t, asAlice } = setup()
    const toolId = await asAlice.mutation(api.tools.create, drill)
    await t.run((ctx) => ctx.db.delete('tools', toolId))
    await expect(asAlice.mutation(api.tools.remove, { toolId })).rejects.toThrow(/not_found/)
  })

  it('is forbidden for another neighbor', async () => {
    const { t, asAlice, asBob } = setup()
    const toolId = await asAlice.mutation(api.tools.create, drill)
    await expect(asBob.mutation(api.tools.remove, { toolId })).rejects.toThrow(/forbidden/)
    expect(await t.run((ctx) => ctx.db.get('tools', toolId))).not.toBeNull()
  })

  it('lets the owner remove the tool, its bookmarks, photo and pending requests, keeping history', async () => {
    const s = setup()
    const { t, asAlice, asBob, asDana } = s
    const imageId = await storeImage(t)
    const toolId = await asAlice.mutation(api.tools.create, { ...drill, imageId })
    const otherTool = await asAlice.mutation(api.tools.create, rake)
    const returned = await lendDrill(s, toolId)
    await asAlice.mutation(api.loans.markReturned, { loanId: returned })
    const declined = await asDana.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) })
    await asAlice.mutation(api.loans.decline, { loanId: declined })
    const pending = await asBob.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) })
    const otherPending = await asBob.mutation(api.loans.request, {
      toolId: otherTool,
      startDate: day(1),
      endDate: day(2),
    })
    await asBob.mutation(api.bookmarks.add, { toolId })
    await asDana.mutation(api.bookmarks.add, { toolId })
    await asBob.mutation(api.bookmarks.add, { toolId: otherTool })

    await expect(asAlice.mutation(api.tools.remove, { toolId })).resolves.toBeNull()

    const after = await t.run(async (ctx) => ({
      tool: await ctx.db.get('tools', toolId),
      bookmarks: await ctx.db.query('bookmarks').collect(),
      returned: await ctx.db.get('loans', returned),
      declined: await ctx.db.get('loans', declined),
      pending: await ctx.db.get('loans', pending),
      otherPending: await ctx.db.get('loans', otherPending),
    }))
    expect(after.tool).toBeNull()
    expect(after.bookmarks.map((b) => b.toolId)).toEqual([otherTool])
    expect(after.returned?.status).toBe('returned')
    expect(after.declined?.status).toBe('declined')
    expect(after.pending).toMatchObject({ status: 'declined', decidedAt: expect.any(Number) })
    expect(after.otherPending?.status).toBe('pending')
    expect(await imageExists(t, imageId)).toBe(false)
  })

  it('blocks the owner while the tool is on loan', async () => {
    const s = setup()
    const toolId = await s.asAlice.mutation(api.tools.create, drill)
    const loanId = await lendDrill(s, toolId)
    await expect(s.asAlice.mutation(api.tools.remove, { toolId })).rejects.toThrow(/conflict/)
    expect(await s.t.run((ctx) => ctx.db.get('tools', toolId))).not.toBeNull()

    // Once it's back, the owner can remove it.
    await s.asAlice.mutation(api.loans.markReturned, { loanId })
    await s.asAlice.mutation(api.tools.remove, { toolId })
    expect(await s.t.run((ctx) => ctx.db.get('tools', toolId))).toBeNull()
  })

  it('lets an admin remove someone else’s tool, even while it is on loan', async () => {
    const s = setup()
    await makeDanaAdmin(s)
    const imageId = await storeImage(s.t)
    const toolId = await s.asAlice.mutation(api.tools.create, { ...drill, imageId })
    const loanId = await lendDrill(s, toolId)
    await s.asBob.mutation(api.bookmarks.add, { toolId })

    await expect(s.asDana.mutation(api.tools.remove, { toolId })).resolves.toBeNull()

    const after = await s.t.run(async (ctx) => ({
      tool: await ctx.db.get('tools', toolId),
      bookmarks: await ctx.db.query('bookmarks').collect(),
      loan: await ctx.db.get('loans', loanId),
    }))
    expect(after.tool).toBeNull()
    expect(after.bookmarks).toEqual([])
    // The approved loan stays as history; the board queries skip it.
    expect(after.loan?.status).toBe('approved')
    expect(await imageExists(s.t, imageId)).toBe(false)
    expect(await s.asBob.query(api.loans.myRequests, {})).toEqual([])
  })

  it("never deletes another listing's photo: Bob can't borrow Alice's photo, then remove it", async () => {
    const { t, asAlice, asBob } = setup()
    const alicesImage = await storeImage(t)
    const alicesTool = await asAlice.mutation(api.tools.create, { ...drill, imageId: alicesImage })
    await expect(asBob.mutation(api.tools.create, { ...rake, imageId: alicesImage })).rejects.toThrow(
      /invalid_argument/,
    )
    const bobsTool = await asBob.mutation(api.tools.create, rake)
    await expect(
      asBob.mutation(api.tools.update, { toolId: bobsTool, ...rake, imageId: alicesImage }),
    ).rejects.toThrow(/invalid_argument/)

    await asBob.mutation(api.tools.remove, { toolId: bobsTool })

    expect(await imageExists(t, alicesImage)).toBe(true)
    expect((await asAlice.query(api.tools.get, { toolId: alicesTool }))?.imageUrl).toEqual(expect.any(String))
  })
})
