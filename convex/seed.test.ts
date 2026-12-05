// @vitest-environment edge-runtime
import { convexTest } from 'convex-test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, internal } from './_generated/api'
import schema from './schema'
import { SEED_IMAGES } from './seedImages'
import { modules } from './test.setup'

describe('seed', () => {
  it('creates users, tools across every category, one approved loan and one pending request', async () => {
    const t = convexTest(schema, modules)
    const result = await t.mutation(internal.seed.seed, {})
    expect(result).toEqual({ skipped: false, users: 3, tools: expect.any(Number), loans: 2 })

    const { users, tools, loans } = await t.run(async (ctx) => ({
      users: await ctx.db.query('users').collect(),
      tools: await ctx.db.query('tools').collect(),
      loans: await ctx.db.query('loans').collect(),
    }))
    expect(users.map((u) => u.clerkUserId).sort()).toEqual(['seed_amara', 'seed_ben', 'seed_chen'])
    expect(users.map((u) => u.name).sort()).toEqual(['Amara Okafor', 'Ben Carter', 'Chen Wei'])
    expect(tools).toHaveLength(result.skipped ? 0 : result.tools)
    expect(tools.length).toBeGreaterThanOrEqual(10)
    expect(new Set(tools.map((x) => x.category))).toEqual(
      new Set(['power_tools', 'hand_tools', 'garden', 'kitchen', 'camping', 'cleaning', 'other']),
    )
    expect(new Set(tools.map((x) => x.condition))).toEqual(new Set(['like_new', 'good', 'fair', 'worn']))
    expect(new Set(tools.map((x) => x.ownerId)).size).toBe(3)
    expect(loans.map((l) => l.status).sort()).toEqual(['approved', 'pending'])
    for (const l of loans) {
      const tool = tools.find((x) => x._id === l.toolId)
      expect(tool?.ownerId).toBe(l.ownerId)
      expect(l.borrowerId).not.toBe(l.ownerId)
    }

    // The seeded data is valid for the public API: one tool is on loan.
    const listed = await t.query(api.tools.listPublic, {})
    expect(listed).toHaveLength(tools.length - 1)
  })

  it('is idempotent', async () => {
    const t = convexTest(schema, modules)
    await t.mutation(internal.seed.seed, {})
    expect(await t.mutation(internal.seed.seed, {})).toEqual({ skipped: true })
    const counts = await t.run(async (ctx) => ({
      users: (await ctx.db.query('users').collect()).length,
      tools: (await ctx.db.query('tools').collect()).length,
      loans: (await ctx.db.query('loans').collect()).length,
    }))
    expect(counts).toEqual({ users: 3, tools: expect.any(Number), loans: 2 })
    expect(counts.tools).toBeGreaterThanOrEqual(10)
  })
})

const SEED_UA = 'LendLoopSeed/1.0 (dev seed images)'

function urlFor(tool: string) {
  const image = SEED_IMAGES.find((i) => i.tool === tool)
  if (!image) throw new Error(`no seed image for ${tool}`)
  return image.url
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

async function allTools(t: ReturnType<typeof convexTest>) {
  return t.run((ctx) => ctx.db.query('tools').collect())
}

async function storedFiles(t: ReturnType<typeof convexTest>) {
  return t.run((ctx) => ctx.db.system.query('_storage').collect())
}

async function addRealUserTool(t: ReturnType<typeof convexTest>, name: string) {
  return t.run(async (ctx) => {
    const ownerId = await ctx.db.insert('users', { clerkUserId: 'user_real', name: 'Real Neighbor' })
    return ctx.db.insert('tools', {
      ownerId,
      name,
      category: 'power_tools',
      condition: 'good',
      description: 'My own drill.',
    })
  })
}

describe('seedPhotos', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('attaches a photo to every seeded tool, so the public feed shows them', async () => {
    const t = convexTest(schema, modules)
    await t.mutation(internal.seed.seed, {})
    const fetchMock = stubImageFetch()

    expect(await t.action(internal.seed.seedPhotos, {})).toEqual({ attached: 12, skipped: 0, failed: [] })

    const tools = await allTools(t)
    expect(tools).toHaveLength(12)
    expect(tools.every((tool) => tool.imageId !== undefined)).toBe(true)
    expect(new Set(tools.map((tool) => tool.imageId)).size).toBe(12)
    const files = await storedFiles(t)
    expect(files).toHaveLength(12)
    expect(files.every((file) => file.contentType === 'image/jpeg')).toBe(true)

    expect(fetchMock.mock.calls.map(([input]) => requestUrl(input)).sort()).toEqual(
      SEED_IMAGES.map((image) => image.url).sort(),
    )

    const listed = await t.query(api.tools.listPublic, {})
    expect(listed).toHaveLength(11) // the drill is on loan
    for (const tool of listed) expect(tool.imageUrl).toEqual(expect.any(String))
  })

  it('sends a User-Agent header, as Wikimedia requires', async () => {
    const t = convexTest(schema, modules)
    await t.mutation(internal.seed.seed, {})
    const fetchMock = stubImageFetch()
    await t.action(internal.seed.seedPhotos, {})

    expect(fetchMock).toHaveBeenCalledTimes(12)
    for (const [, init] of fetchMock.mock.calls) {
      expect(new Headers(init?.headers).get('user-agent')).toBe(SEED_UA)
    }
  })

  it('is idempotent: a second run fetches and attaches nothing', async () => {
    const t = convexTest(schema, modules)
    await t.mutation(internal.seed.seed, {})
    const fetchMock = stubImageFetch()
    await t.action(internal.seed.seedPhotos, {})
    const before = (await allTools(t)).map((tool) => tool.imageId)

    expect(await t.action(internal.seed.seedPhotos, {})).toEqual({ attached: 0, skipped: 0, failed: [] })
    expect(fetchMock).toHaveBeenCalledTimes(12)
    expect((await allTools(t)).map((tool) => tool.imageId)).toEqual(before)
    expect(await storedFiles(t)).toHaveLength(12)
  })

  it("never touches a real user's tool, even one named like a seed tool", async () => {
    const t = convexTest(schema, modules)
    await t.mutation(internal.seed.seed, {})
    const realToolId = await addRealUserTool(t, 'Cordless drill')

    const needing = await t.query(internal.seed.toolsNeedingPhotos, {})
    expect(needing).toHaveLength(12)
    expect(needing.map((tool) => tool.toolId)).not.toContain(realToolId)

    const fetchMock = stubImageFetch()
    expect(await t.action(internal.seed.seedPhotos, {})).toEqual({ attached: 12, skipped: 0, failed: [] })
    expect(fetchMock).toHaveBeenCalledTimes(12)
    const realTool = await t.run((ctx) => ctx.db.get('tools', realToolId))
    expect(realTool?.imageId).toBeUndefined()
  })

  it('reports tools whose download fails and still attaches the rest', async () => {
    const t = convexTest(schema, modules)
    await t.mutation(internal.seed.seed, {})
    stubImageFetch((url) => {
      if (url === urlFor('Wheelbarrow')) {
        return new Response('<html>not an image</html>', { headers: { 'content-type': 'text/html' } })
      }
      if (url === urlFor('Stand mixer')) {
        return new Response('missing', { status: 404, headers: { 'content-type': 'image/jpeg' } })
      }
      if (url === urlFor('Hedge trimmer')) throw new TypeError('network down')
      return undefined
    })

    const result = await t.action(internal.seed.seedPhotos, {})
    expect(result.attached).toBe(9)
    expect(result.skipped).toBe(0)
    expect([...result.failed].sort()).toEqual(['Hedge trimmer', 'Stand mixer', 'Wheelbarrow'])

    const tools = await allTools(t)
    for (const name of result.failed) {
      expect(tools.find((tool) => tool.name === name)?.imageId).toBeUndefined()
    }
    expect(await storedFiles(t)).toHaveLength(9) // nothing stored for the failures

    // A later run retries only the failures.
    stubImageFetch()
    expect(await t.action(internal.seed.seedPhotos, {})).toEqual({ attached: 3, skipped: 0, failed: [] })
  })

  it('does nothing before the seed has run', async () => {
    const t = convexTest(schema, modules)
    await addRealUserTool(t, 'Cordless drill')
    const fetchMock = stubImageFetch()
    expect(await t.action(internal.seed.seedPhotos, {})).toEqual({ attached: 0, skipped: 0, failed: [] })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('setToolImage', () => {
  const storeFile = (t: ReturnType<typeof convexTest>) =>
    t.run((ctx) => ctx.storage.store(new Blob(['jpeg'], { type: 'image/jpeg' })))

  it('attaches the file to a seed tool without a photo', async () => {
    const t = convexTest(schema, modules)
    await t.mutation(internal.seed.seed, {})
    const [tool] = await allTools(t)
    const storageId = await storeFile(t)

    expect(await t.mutation(internal.seed.setToolImage, { toolId: tool._id, storageId })).toBe(true)
    expect((await t.run((ctx) => ctx.db.get('tools', tool._id)))?.imageId).toBe(storageId)
  })

  it('refuses a seed tool that already has a photo and deletes the new file', async () => {
    const t = convexTest(schema, modules)
    await t.mutation(internal.seed.seed, {})
    const [tool] = await allTools(t)
    const first = await storeFile(t)
    await t.mutation(internal.seed.setToolImage, { toolId: tool._id, storageId: first })
    const second = await storeFile(t)

    expect(await t.mutation(internal.seed.setToolImage, { toolId: tool._id, storageId: second })).toBe(false)
    expect((await t.run((ctx) => ctx.db.get('tools', tool._id)))?.imageId).toBe(first)
    expect((await storedFiles(t)).map((file) => file._id)).toEqual([first])
  })

  it("refuses a real user's tool and deletes the new file", async () => {
    const t = convexTest(schema, modules)
    await t.mutation(internal.seed.seed, {})
    const realToolId = await addRealUserTool(t, 'Cordless drill')
    const storageId = await storeFile(t)

    expect(await t.mutation(internal.seed.setToolImage, { toolId: realToolId, storageId })).toBe(false)
    expect((await t.run((ctx) => ctx.db.get('tools', realToolId)))?.imageId).toBeUndefined()
    expect(await storedFiles(t)).toHaveLength(0)
  })

  it('refuses a deleted tool and deletes the new file', async () => {
    const t = convexTest(schema, modules)
    await t.mutation(internal.seed.seed, {})
    const [tool] = await allTools(t)
    await t.run(async (ctx) => {
      for (const loan of await ctx.db.query('loans').collect()) await ctx.db.delete('loans', loan._id)
      await ctx.db.delete('tools', tool._id)
    })
    const storageId = await storeFile(t)

    expect(await t.mutation(internal.seed.setToolImage, { toolId: tool._id, storageId })).toBe(false)
    expect(await storedFiles(t)).toHaveLength(0)
  })
})
