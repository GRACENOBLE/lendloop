import { v, type Infer } from 'convex/values'
import { internal } from './_generated/api'
import type { Doc, Id } from './_generated/dataModel'
import { internalAction, internalMutation, internalQuery, type QueryCtx } from './_generated/server'
import type { toolCategory, toolCondition } from './schema'
import { SEED_IMAGES } from './seedImages'

type SeedResult = { skipped: true } | { skipped: false; users: number; tools: number; loans: number }

type SeedUserKey = 'amara' | 'ben' | 'chen'

const SEED_USERS: Record<SeedUserKey, { clerkUserId: string; name: string }> = {
  amara: { clerkUserId: 'seed_amara', name: 'Amara Okafor' },
  ben: { clerkUserId: 'seed_ben', name: 'Ben Carter' },
  chen: { clerkUserId: 'seed_chen', name: 'Chen Wei' },
}

export const SEED_TOOLS: readonly {
  owner: SeedUserKey
  name: string
  category: Infer<typeof toolCategory>
  condition: Infer<typeof toolCondition>
  description: string
}[] = [
  {
    owner: 'amara',
    name: 'Cordless drill',
    category: 'power_tools',
    condition: 'good',
    description: '18V with two batteries and a small bit set. Charger lives in the case.',
  },
  {
    owner: 'amara',
    name: 'Stand mixer',
    category: 'kitchen',
    condition: 'like_new',
    description: 'Comes with the dough hook, whisk and paddle. Great for holiday baking.',
  },
  {
    owner: 'amara',
    name: 'Hedge trimmer',
    category: 'garden',
    condition: 'fair',
    description: 'Electric, 50 cm blade. Needs an extension cord for the back of most yards.',
  },
  {
    owner: 'amara',
    name: 'Carpet cleaner',
    category: 'cleaning',
    condition: 'good',
    description: 'Upright shampooer. Bring your own solution; please empty the tank after.',
  },
  {
    owner: 'ben',
    name: 'Four-person tent',
    category: 'camping',
    condition: 'good',
    description: 'Pops up in ten minutes. Rain fly and stakes included, one pole has tape on it.',
  },
  {
    owner: 'ben',
    name: 'Claw hammer and nail set',
    category: 'hand_tools',
    condition: 'worn',
    description: 'Old faithful. The grip is worn smooth but it still drives nails fine.',
  },
  {
    owner: 'ben',
    name: 'Circular saw',
    category: 'power_tools',
    condition: 'fair',
    description: '7¼-inch blade, recently sharpened. Safety glasses come with it.',
  },
  {
    owner: 'ben',
    name: 'Folding ladder',
    category: 'other',
    condition: 'good',
    description: 'Six-foot aluminum step ladder. Fits in most hatchbacks.',
  },
  {
    owner: 'chen',
    name: 'Pressure washer',
    category: 'cleaning',
    condition: 'like_new',
    description: 'Electric, 2000 PSI. Perfect for decks and patios.',
  },
  {
    owner: 'chen',
    name: 'Socket wrench set',
    category: 'hand_tools',
    condition: 'good',
    description: 'Metric and imperial sockets in a labelled case. Please count them on return.',
  },
  {
    owner: 'chen',
    name: 'Camping stove',
    category: 'camping',
    condition: 'worn',
    description: 'Two-burner propane stove. Works well; the lid hinge is a little loose.',
  },
  {
    owner: 'chen',
    name: 'Wheelbarrow',
    category: 'garden',
    condition: 'fair',
    description: 'Steel tub, air tire. Handy for mulch day.',
  },
]

/** `YYYY-MM-DD` in UTC, `offset` days from `now`. */
function isoDay(now: number, offset: number) {
  return new Date(now + offset * 86_400_000).toISOString().slice(0, 10)
}

/**
 * Fills the dev database with neighbors, tools and a couple of loans.
 * Run with `npx convex run seed:seed`, then `npx convex run seed:seedPhotos` for photos.
 * Safe to re-run: does nothing if already seeded.
 */
export const seed = internalMutation({
  args: {},
  handler: async (ctx): Promise<SeedResult> => {
    const existing = await ctx.db
      .query('users')
      .withIndex('by_clerk_user_id', (q) => q.eq('clerkUserId', SEED_USERS.amara.clerkUserId))
      .unique()
    if (existing) return { skipped: true }

    const users = {} as Record<SeedUserKey, Id<'users'>>
    for (const key of Object.keys(SEED_USERS) as SeedUserKey[]) {
      users[key] = await ctx.db.insert('users', SEED_USERS[key])
    }

    const tools = new Map<string, { id: Id<'tools'>; ownerId: Id<'users'> }>()
    for (const { owner, ...tool } of SEED_TOOLS) {
      const ownerId = users[owner]
      tools.set(tool.name, { id: await ctx.db.insert('tools', { ...tool, ownerId }), ownerId })
    }

    const toolNamed = (name: string) => {
      const tool = tools.get(name)
      if (!tool) throw new Error(`seed tool missing: ${name}`)
      return tool
    }
    const now = Date.now()
    const lent = toolNamed('Cordless drill') // Amara's, borrowed by Ben
    const asked = toolNamed('Four-person tent') // Ben's, requested by Chen
    await ctx.db.insert('loans', {
      toolId: lent.id,
      ownerId: lent.ownerId,
      borrowerId: users.ben,
      startDate: isoDay(now, -1),
      endDate: isoDay(now, 3),
      status: 'approved',
      decidedAt: now,
    })
    await ctx.db.insert('loans', {
      toolId: asked.id,
      ownerId: asked.ownerId,
      borrowerId: users.chen,
      startDate: isoDay(now, 5),
      endDate: isoDay(now, 8),
      status: 'pending',
    })

    return { skipped: false, users: Object.keys(users).length, tools: tools.size, loans: 2 }
  },
})

// ---------------------------------------------------------------------------
// Photos for the seeded tools (dev only): `npx convex run seed:seedPhotos`
// ---------------------------------------------------------------------------

/** Wikimedia asks automated clients to identify themselves; requests without a UA are refused. */
const SEED_PHOTO_USER_AGENT = 'LendLoopSeed/1.0 (dev seed images)'

const SEED_CLERK_USER_IDS = new Set(Object.values(SEED_USERS).map((user) => user.clerkUserId))

interface SeedToolNeedingPhoto {
  toolId: Id<'tools'>
  name: string
}

interface SeedPhotosResult {
  attached: number
  /** Tools `setToolImage` refused because they got a photo (or were deleted) mid-run. */
  skipped: number
  /** Names of tools whose photo could not be downloaded or stored. */
  failed: string[]
}

async function isSeedUser(ctx: QueryCtx, userId: Id<'users'>) {
  const user = await ctx.db.get('users', userId)
  return user !== null && SEED_CLERK_USER_IDS.has(user.clerkUserId)
}

/** Seed users' tools that have no photo yet and have one in SEED_IMAGES. Never real users' tools. */
export const toolsNeedingPhotos = internalQuery({
  args: {},
  handler: async (ctx): Promise<SeedToolNeedingPhoto[]> => {
    const result: SeedToolNeedingPhoto[] = []
    for (const clerkUserId of SEED_CLERK_USER_IDS) {
      const user = await ctx.db
        .query('users')
        .withIndex('by_clerk_user_id', (q) => q.eq('clerkUserId', clerkUserId))
        .unique()
      if (!user) continue
      const tools: Doc<'tools'>[] = await ctx.db
        .query('tools')
        .withIndex('by_owner', (q) => q.eq('ownerId', user._id))
        .collect()
      for (const tool of tools) {
        if (tool.imageId === undefined && SEED_IMAGES.some((image) => image.tool === tool.name)) {
          result.push({ toolId: tool._id, name: tool.name })
        }
      }
    }
    return result
  },
})

/**
 * Attaches a stored photo to a seed tool that still has none. Otherwise (tool gone, already has a
 * photo, or not a seed user's tool) deletes the stored file so it isn't orphaned, and returns false.
 */
export const setToolImage = internalMutation({
  args: { toolId: v.id('tools'), storageId: v.id('_storage') },
  handler: async (ctx, { toolId, storageId }): Promise<boolean> => {
    const tool = await ctx.db.get('tools', toolId)
    if (!tool || tool.imageId !== undefined || !(await isSeedUser(ctx, tool.ownerId))) {
      await ctx.storage.delete(storageId)
      return false
    }
    await ctx.db.patch('tools', toolId, { imageId: storageId })
    return true
  },
})

async function downloadImage(url: string): Promise<Blob> {
  const res = await fetch(url, { headers: { 'User-Agent': SEED_PHOTO_USER_AGENT } })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const contentType = res.headers.get('content-type') ?? ''
  if (!contentType.startsWith('image/')) throw new Error(`not an image (${contentType || 'no content-type'})`)
  return res.blob()
}

/**
 * Downloads a photo from Wikimedia Commons (SEED_IMAGES) into Convex storage for each seeded tool
 * without one. Dev only; run after `seed:seed` with `npx convex run seed:seedPhotos`.
 * Idempotent: tools that already have a photo are not fetched again. One failure doesn't stop the rest.
 */
export const seedPhotos = internalAction({
  args: {},
  handler: async (ctx): Promise<SeedPhotosResult> => {
    const tools = await ctx.runQuery(internal.seed.toolsNeedingPhotos, {})
    const result: SeedPhotosResult = { attached: 0, skipped: 0, failed: [] }

    for (const { toolId, name } of tools) {
      const image = SEED_IMAGES.find((candidate) => candidate.tool === name)
      if (!image) continue // toolsNeedingPhotos only returns tools with an image
      let storageId: Id<'_storage'> | undefined
      try {
        storageId = await ctx.storage.store(await downloadImage(image.url))
        const attached = await ctx.runMutation(internal.seed.setToolImage, { toolId, storageId })
        if (attached) result.attached++
        else result.skipped++
      } catch (err) {
        console.warn(`seedPhotos: ${name}: ${err instanceof Error ? err.message : String(err)}`)
        result.failed.push(name)
        // Stored but not attached (setToolImage threw): don't leave the file behind.
        if (storageId) await ctx.storage.delete(storageId).catch(() => undefined)
      }
    }
    return result
  },
})
