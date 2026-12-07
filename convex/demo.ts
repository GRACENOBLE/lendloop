import { v } from 'convex/values'
import { internal } from './_generated/api'
import type { Doc, Id } from './_generated/dataModel'
import { internalAction, internalMutation, internalQuery, type QueryCtx } from './_generated/server'
import { DEMO_TOOLS, DEMO_USERS, type DemoTool } from './demoCatalog'
import { downloadImage } from './lib/images'
import { deleteListing } from './tools'

/**
 * The demo catalogue: neighbours and tools that fill an empty board, production included.
 *
 *   npx convex run --prod demo:seed          # demo neighbours and their tools (no photos)
 *   npx convex run --prod demo:seedPhotos    # their CC0 / public-domain photos; re-run until remaining is 0
 *   npx convex run --prod demo:unseed        # removes all of it again
 *
 * Demo neighbours (`demo_*` Clerk ids) can't sign in and have no email, so requests for their
 * tools are never answered. Everything here is internal: clients can't call it.
 */

const DEMO_PHOTO_USER_AGENT = 'LendLoopSeed/1.0 (demo catalogue)'

/** Demo neighbours that exist, by catalogue key. */
async function demoUsers(ctx: QueryCtx): Promise<Map<string, Doc<'users'>>> {
  const found = new Map<string, Doc<'users'>>()
  for (const demo of DEMO_USERS) {
    const user = await ctx.db
      .query('users')
      .withIndex('by_clerk_user_id', (q) => q.eq('clerkUserId', demo.clerkUserId))
      .unique()
    if (user) found.set(demo.key, user)
  }
  return found
}

function toolsOf(ctx: QueryCtx, userId: Id<'users'>) {
  return ctx.db
    .query('tools')
    .withIndex('by_owner', (q) => q.eq('ownerId', userId))
    .collect()
}

/**
 * The catalogue taking one tool from each category in turn, reversed: the board lists the newest
 * first, so it opens with one of every category instead of one neighbour's tools in a row.
 */
function insertionOrder(): DemoTool[] {
  const byCategory = new Map<string, DemoTool[]>()
  for (const tool of DEMO_TOOLS) byCategory.set(tool.category, [...(byCategory.get(tool.category) ?? []), tool])
  const queues = [...byCategory.values()]
  const order: DemoTool[] = []
  while (order.length < DEMO_TOOLS.length) {
    for (const queue of queues) {
      const next = queue.shift()
      if (next) order.push(next)
    }
  }
  return order.reverse()
}

/**
 * Adds the demo neighbours and the catalogue tools that are missing (matched by owner and name),
 * without photos. Idempotent: a second run adds nothing. A demo tool someone removed comes back.
 */
export const seed = internalMutation({
  args: {},
  handler: async (ctx): Promise<{ users: number; tools: number }> => {
    const users = await demoUsers(ctx)
    let addedUsers = 0
    for (const demo of DEMO_USERS) {
      if (users.has(demo.key)) continue
      const userId = await ctx.db.insert('users', { clerkUserId: demo.clerkUserId, name: demo.name })
      users.set(demo.key, (await ctx.db.get('users', userId))!)
      addedUsers++
    }

    const listed = new Map<string, Set<string>>()
    for (const [key, user] of users) listed.set(key, new Set((await toolsOf(ctx, user._id)).map((tool) => tool.name)))

    let addedTools = 0
    for (const { owner: key, name, category, condition, description } of insertionOrder()) {
      if (listed.get(key)!.has(name)) continue
      await ctx.db.insert('tools', { ownerId: users.get(key)!._id, name, category, condition, description })
      addedTools++
    }
    return { users: addedUsers, tools: addedTools }
  },
})

/** Demo neighbours' tools with no photo yet that have one in the catalogue. Never real neighbours' tools. */
export const toolsNeedingPhotos = internalQuery({
  args: {},
  handler: async (ctx): Promise<{ toolId: Id<'tools'>; url: string; name: string }[]> => {
    const result = []
    for (const [key, user] of await demoUsers(ctx)) {
      for (const tool of await toolsOf(ctx, user._id)) {
        const demo = DEMO_TOOLS.find((candidate) => candidate.owner === key && candidate.name === tool.name)
        if (tool.imageId === undefined && demo) result.push({ toolId: tool._id, url: demo.image.url, name: tool.name })
      }
    }
    return result
  },
})

/**
 * Attaches a stored photo to a demo tool that still has none. Otherwise (tool gone, already has a
 * photo, or not a demo neighbour's tool) deletes the stored file so it isn't orphaned, and returns false.
 */
export const setToolImage = internalMutation({
  args: { toolId: v.id('tools'), storageId: v.id('_storage') },
  handler: async (ctx, { toolId, storageId }): Promise<boolean> => {
    const tool = await ctx.db.get('tools', toolId)
    const owner = tool && (await ctx.db.get('users', tool.ownerId))
    const isDemo = owner !== null && DEMO_USERS.some((demo) => demo.clerkUserId === owner.clerkUserId)
    if (!tool || tool.imageId !== undefined || !isDemo) {
      await ctx.storage.delete(storageId)
      return false
    }
    await ctx.db.patch('tools', toolId, { imageId: storageId })
    return true
  },
})

interface SeedPhotosResult {
  attached: number
  /** Files `setToolImage` refused: the tool got a photo, or was removed, mid-run. */
  skipped: number
  /** Names of tools whose photo could not be downloaded or stored; the next run retries them. */
  failed: string[]
  /** Demo tools still without a photo after this run. */
  remaining: number
}

/**
 * Downloads each demo tool's photo (960px Wikimedia Commons renditions) into Convex storage and
 * attaches it, one at a time, at most `limit` tools a run. Idempotent: tools with a photo are
 * skipped, so re-run until `remaining` is 0. One failure doesn't stop the rest.
 */
export const seedPhotos = internalAction({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, { limit }): Promise<SeedPhotosResult> => {
    const needing = await ctx.runQuery(internal.demo.toolsNeedingPhotos, {})
    const batch = limit === undefined ? needing : needing.slice(0, Math.max(0, limit))
    const result: SeedPhotosResult = { attached: 0, skipped: 0, failed: [], remaining: needing.length }

    for (const { toolId, url, name } of batch) {
      let storageId: Id<'_storage'> | undefined
      try {
        storageId = await ctx.storage.store(await downloadImage(url, DEMO_PHOTO_USER_AGENT))
        if (await ctx.runMutation(internal.demo.setToolImage, { toolId, storageId })) {
          result.attached++
          result.remaining--
        } else {
          result.skipped++
          result.remaining--
        }
      } catch (err) {
        console.warn(`demo.seedPhotos: ${name}: ${err instanceof Error ? err.message : String(err)}`)
        result.failed.push(name)
        // Stored but not attached (setToolImage threw): don't leave the file behind.
        if (storageId) await ctx.storage.delete(storageId).catch(() => undefined)
      }
    }
    return result
  },
})

/**
 * Removes the demo catalogue: every demo neighbour's tools (as `tools.remove` does: bookmarks and
 * photos deleted, pending requests declined and their borrowers told), then the neighbours.
 */
export const unseed = internalMutation({
  args: {},
  handler: async (ctx): Promise<{ users: number; tools: number }> => {
    let tools = 0
    const users = await demoUsers(ctx)
    for (const user of users.values()) {
      for (const tool of await toolsOf(ctx, user._id)) {
        await deleteListing(ctx, tool)
        tools++
      }
      await ctx.db.delete('users', user._id)
    }
    return { users: users.size, tools }
  },
})
