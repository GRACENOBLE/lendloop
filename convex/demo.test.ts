// @vitest-environment edge-runtime
import { convexTest } from 'convex-test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, internal } from './_generated/api'
import { DEMO_TOOLS, DEMO_USERS } from './demoCatalog'
import schema from './schema'
import { modules } from './test.setup'

type T = ReturnType<typeof convexTest>

const TOTAL = DEMO_TOOLS.length
const DEMO_UA = 'LendLoopSeed/1.0 (demo catalogue)'

const allTools = (t: T) => t.run((ctx) => ctx.db.query('tools').collect())
const allUsers = (t: T) => t.run((ctx) => ctx.db.query('users').collect())
const storedFiles = (t: T) => t.run((ctx) => ctx.db.system.query('_storage').collect())
const storeFile = (t: T) => t.run((ctx) => ctx.storage.store(new Blob(['jpeg'], { type: 'image/jpeg' })))

function urlFor(name: string) {
  const tool = DEMO_TOOLS.find((candidate) => candidate.name === name)
  if (!tool) throw new Error(`no demo tool named ${name}`)
  return tool.image.url
}

function requestUrl(input: RequestInfo | URL) {
  if (typeof input === 'string') return input
  return input instanceof URL ? input.href : input.url
}

/** A fetch stub that serves a tiny JPEG, unless `override` answers (or throws) for that URL. */
function stubImageFetch(override?: (url: string) => Response | undefined) {
  const fetchMock = vi.fn<typeof fetch>(async (input) => {
    const url = requestUrl(input)
    return (
      override?.(url) ??
      new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), { headers: { 'content-type': 'image/jpeg' } })
    )
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

/** A real neighbour (not a demo account) with one listing of their own. */
async function addRealUser(t: T, toolName = DEMO_TOOLS[0].name) {
  return t.run(async (ctx) => {
    const userId = await ctx.db.insert('users', { clerkUserId: 'user_real', name: 'Real Neighbour' })
    const toolId = await ctx.db.insert('tools', {
      ownerId: userId,
      name: toolName,
      category: 'power_tools',
      condition: 'good',
      description: 'My own one.',
    })
    return { userId, toolId }
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('demo.seed', () => {
  it('creates every demo neighbour and lists every catalogue tool under its owner', async () => {
    const t = convexTest(schema, modules)
    expect(await t.mutation(internal.demo.seed, {})).toEqual({ users: DEMO_USERS.length, tools: TOTAL })

    const users = await allUsers(t)
    expect(users.map((user) => user.clerkUserId).sort()).toEqual(DEMO_USERS.map((user) => user.clerkUserId).sort())
    for (const user of users) {
      expect(user.email).toBeUndefined()
      expect(user.role).toBeUndefined()
    }

    const tools = await allTools(t)
    expect(tools).toHaveLength(TOTAL)
    const ownerKey = new Map(users.map((user) => [user._id, DEMO_USERS.find((d) => d.clerkUserId === user.clerkUserId)?.key]))
    for (const demo of DEMO_TOOLS) {
      const tool = tools.find((candidate) => candidate.name === demo.name)
      expect(tool, demo.name).toMatchObject({
        category: demo.category,
        condition: demo.condition,
        description: demo.description,
      })
      expect(ownerKey.get(tool!.ownerId), demo.name).toBe(demo.owner)
    }
    expect(await t.run((ctx) => ctx.db.query('loans').collect())).toEqual([])
  })

  it('is idempotent: a second run adds nothing', async () => {
    const t = convexTest(schema, modules)
    await t.mutation(internal.demo.seed, {})
    expect(await t.mutation(internal.demo.seed, {})).toEqual({ users: 0, tools: 0 })
    expect(await allTools(t)).toHaveLength(TOTAL)
    expect(await allUsers(t)).toHaveLength(DEMO_USERS.length)
  })

  it('adds back only what is missing, and ignores real neighbours’ tools with the same name', async () => {
    const t = convexTest(schema, modules)
    const { toolId: realToolId } = await addRealUser(t)
    await t.mutation(internal.demo.seed, {})
    const [first] = (await allTools(t)).filter((tool) => tool._id !== realToolId)
    await t.run((ctx) => ctx.db.delete('tools', first._id))

    expect(await t.mutation(internal.demo.seed, {})).toEqual({ users: 0, tools: 1 })
    expect(await allTools(t)).toHaveLength(TOTAL + 1)
    expect(await t.run((ctx) => ctx.db.get('tools', realToolId))).not.toBeNull()
  })

  it('mixes categories at the top of the newest-first board, instead of one neighbour at a time', async () => {
    const t = convexTest(schema, modules)
    await t.mutation(internal.demo.seed, {})
    const newest = (await t.query(api.tools.listPublic, {})).slice(0, 7)
    expect(new Set(newest.map((tool) => tool.category)).size).toBe(7)
  })

  it('makes the demo tools visible on the signed-out board', async () => {
    const t = convexTest(schema, modules)
    await t.mutation(internal.demo.seed, {})
    expect((await t.query(api.tools.publicCategoryCounts, {})).total).toBe(TOTAL)
  })
})

describe('demo.seedPhotos', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  it('downloads each tool’s catalogue photo, with a User-Agent, and attaches it', async () => {
    const t = convexTest(schema, modules)
    await t.mutation(internal.demo.seed, {})
    const fetchMock = stubImageFetch()

    expect(await t.action(internal.demo.seedPhotos, {})).toEqual({
      attached: TOTAL,
      skipped: 0,
      failed: [],
      remaining: 0,
    })

    const tools = await allTools(t)
    expect(tools.every((tool) => tool.imageId !== undefined)).toBe(true)
    expect(new Set(tools.map((tool) => tool.imageId)).size).toBe(TOTAL)
    expect(await storedFiles(t)).toHaveLength(TOTAL)
    expect(fetchMock.mock.calls.map(([input]) => requestUrl(input)).sort()).toEqual(
      DEMO_TOOLS.map((tool) => tool.image.url).sort(),
    )
    for (const [, init] of fetchMock.mock.calls) {
      expect(new Headers(init?.headers).get('user-agent')).toBe(DEMO_UA)
    }
  })

  it('works through at most `limit` tools a run, and reports how many remain', async () => {
    const t = convexTest(schema, modules)
    await t.mutation(internal.demo.seed, {})
    const fetchMock = stubImageFetch()

    expect(await t.action(internal.demo.seedPhotos, { limit: 5 })).toEqual({
      attached: 5,
      skipped: 0,
      failed: [],
      remaining: TOTAL - 5,
    })
    expect(fetchMock).toHaveBeenCalledTimes(5)

    expect(await t.action(internal.demo.seedPhotos, {})).toMatchObject({ attached: TOTAL - 5, remaining: 0 })
    expect(await t.action(internal.demo.seedPhotos, {})).toEqual({ attached: 0, skipped: 0, failed: [], remaining: 0 })
    expect(fetchMock).toHaveBeenCalledTimes(TOTAL)
  })

  it('reports failed downloads, stores nothing for them, and retries them next run', async () => {
    const t = convexTest(schema, modules)
    await t.mutation(internal.demo.seed, {})
    const [a, b, c] = DEMO_TOOLS.map((tool) => tool.name)
    stubImageFetch((url) => {
      if (url === urlFor(a)) return new Response('<html/>', { headers: { 'content-type': 'text/html' } })
      if (url === urlFor(b)) return new Response('busy', { status: 429, headers: { 'content-type': 'image/jpeg' } })
      if (url === urlFor(c)) throw new TypeError('network down')
      return undefined
    })

    const result = await t.action(internal.demo.seedPhotos, {})
    expect(result).toMatchObject({ attached: TOTAL - 3, skipped: 0, remaining: 3 })
    expect([...result.failed].sort()).toEqual([a, b, c].sort())
    expect(await storedFiles(t)).toHaveLength(TOTAL - 3)

    stubImageFetch()
    expect(await t.action(internal.demo.seedPhotos, {})).toEqual({ attached: 3, skipped: 0, failed: [], remaining: 0 })
  })

  it("never touches a real neighbour's tool", async () => {
    const t = convexTest(schema, modules)
    const { toolId } = await addRealUser(t)
    await t.mutation(internal.demo.seed, {})
    stubImageFetch()
    await t.action(internal.demo.seedPhotos, {})
    expect((await t.run((ctx) => ctx.db.get('tools', toolId)))?.imageId).toBeUndefined()
  })

  it('does nothing before the seed has run', async () => {
    const t = convexTest(schema, modules)
    await addRealUser(t)
    const fetchMock = stubImageFetch()
    expect(await t.action(internal.demo.seedPhotos, {})).toEqual({ attached: 0, skipped: 0, failed: [], remaining: 0 })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('demo.setToolImage', () => {
  it('attaches the file to a demo tool without a photo', async () => {
    const t = convexTest(schema, modules)
    await t.mutation(internal.demo.seed, {})
    const [tool] = await allTools(t)
    const storageId = await storeFile(t)
    expect(await t.mutation(internal.demo.setToolImage, { toolId: tool._id, storageId })).toBe(true)
    expect((await t.run((ctx) => ctx.db.get('tools', tool._id)))?.imageId).toBe(storageId)
  })

  it('refuses a tool that already has a photo, and deletes the new file', async () => {
    const t = convexTest(schema, modules)
    await t.mutation(internal.demo.seed, {})
    const [tool] = await allTools(t)
    const first = await storeFile(t)
    await t.mutation(internal.demo.setToolImage, { toolId: tool._id, storageId: first })
    const second = await storeFile(t)
    expect(await t.mutation(internal.demo.setToolImage, { toolId: tool._id, storageId: second })).toBe(false)
    expect((await storedFiles(t)).map((file) => file._id)).toEqual([first])
  })

  it("refuses a real neighbour's tool, and deletes the new file", async () => {
    const t = convexTest(schema, modules)
    await t.mutation(internal.demo.seed, {})
    const { toolId } = await addRealUser(t)
    const storageId = await storeFile(t)
    expect(await t.mutation(internal.demo.setToolImage, { toolId, storageId })).toBe(false)
    expect(await storedFiles(t)).toHaveLength(0)
  })
})

describe('demo.unseed', () => {
  it('removes the demo neighbours, their tools and photos, and leaves real neighbours alone', async () => {
    const t = convexTest(schema, modules)
    await t.mutation(internal.demo.seed, {})
    stubImageFetch()
    await t.action(internal.demo.seedPhotos, {})
    const { userId, toolId: realToolId } = await addRealUser(t)
    const demoTool = (await allTools(t)).find((tool) => tool._id !== realToolId)!

    // A real neighbour saved a demo tool and asked to borrow it.
    const loanId = await t.run(async (ctx) => {
      await ctx.db.insert('bookmarks', { userId, toolId: demoTool._id })
      return ctx.db.insert('loans', {
        toolId: demoTool._id,
        ownerId: demoTool.ownerId,
        borrowerId: userId,
        startDate: '2026-12-20',
        endDate: '2026-12-22',
        status: 'pending',
      })
    })

    expect(await t.mutation(internal.demo.unseed, {})).toEqual({ users: DEMO_USERS.length, tools: TOTAL })

    expect((await allUsers(t)).map((user) => user._id)).toEqual([userId])
    expect((await allTools(t)).map((tool) => tool._id)).toEqual([realToolId])
    expect(await storedFiles(t)).toHaveLength(0)
    expect(await t.run((ctx) => ctx.db.query('bookmarks').collect())).toEqual([])
    // The request is declined (and the borrower told), as when an owner removes a listing.
    expect((await t.run((ctx) => ctx.db.get('loans', loanId)))?.status).toBe('declined')
  })

  it('does nothing when there is no demo data', async () => {
    const t = convexTest(schema, modules)
    await addRealUser(t)
    expect(await t.mutation(internal.demo.unseed, {})).toEqual({ users: 0, tools: 0 })
    expect(await allTools(t)).toHaveLength(1)
  })
})
