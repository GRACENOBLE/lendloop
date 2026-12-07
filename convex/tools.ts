import { ConvexError, v, type Infer } from 'convex/values'
import type { Doc, Id } from './_generated/dataModel'
import { mutation, query, type MutationCtx, type QueryCtx } from './_generated/server'
import { getCurrentUser, isAdmin, requireCurrentUser, upsertCurrentUser } from './lib/auth'
import { scheduleLoanEvent } from './lib/automation'
import { isTrustedLender, toolAvailability, toolImageUrl, userName, type Availability } from './lib/lending'
import { canEditTool, canRemoveTool } from './lib/permissions'
import { toolCategory, toolCondition } from './schema'

export type ToolCategory = Infer<typeof toolCategory>
export type ToolCondition = Infer<typeof toolCondition>

/** What anyone, signed in or not, may see about a tool. Nothing about the owner. */
export interface PublicTool {
  _id: Id<'tools'>
  name: string
  category: ToolCategory
  imageUrl: string | null
}

export interface ToolSummary extends PublicTool {
  condition: ToolCondition
  description: string
  availability: Availability
  isMine: boolean
}

export interface ToolDetail extends ToolSummary {
  ownerName: string
  /** An admin marked the owner a Trusted Lender. */
  ownerTrusted: boolean
  myPendingRequest: { _id: Id<'loans'>; startDate: string; endDate: string } | null
  /** The caller may call `tools.update` (owner only). */
  canEdit: boolean
  /** The caller may call `tools.remove` (owner or admin). */
  canRemove: boolean
}

export interface MyListing extends ToolSummary {
  pendingRequestCount: number
}

export interface CategoryCounts {
  total: number
  byCategory: Record<ToolCategory, number>
}

// Without a `limit`, listPublic returns at most PUBLIC_LIMIT tools and list at most LIST_LIMIT.
const PUBLIC_LIMIT = 60
const LIST_LIMIT = 100
// The most either list returns, however much is asked for.
const MAX_LIMIT = 500
// publicCategoryCounts counts within the newest COUNT_SCAN_LIMIT tools.
const COUNT_SCAN_LIMIT = 500
const SEARCH_MAX = 100
const SUGGEST_LIMIT = 6

const NAME_MAX = 80
const DESCRIPTION_MAX = 280

interface ToolFilter {
  /** Any of these categories; none (or an empty list) means every category. */
  categories?: ToolCategory[]
  search?: string
}

const toolFilterArgs = { categories: v.optional(v.array(toolCategory)), search: v.optional(v.string()) }
const toolListArgs = { ...toolFilterArgs, limit: v.optional(v.number()) }

/** `limit` as a whole number of tools from 1 to MAX_LIMIT; `fallback` when missing or not a number. */
function listLimit(limit: number | undefined, fallback: number) {
  if (limit === undefined || Number.isNaN(limit)) return fallback
  return Math.min(MAX_LIMIT, Math.max(1, Math.floor(limit)))
}

/** Tools in one category (or any, when undefined), read lazily as they are iterated. */
function inCategory(ctx: QueryCtx, category: ToolCategory | undefined, term: string): AsyncIterable<Doc<'tools'>> {
  if (term) {
    return ctx.db.query('tools').withSearchIndex('search_name', (q) => {
      const matching = q.search('name', term)
      return category ? matching.eq('category', category) : matching
    })
  }
  const q = category
    ? ctx.db.query('tools').withIndex('by_category', (q) => q.eq('category', category))
    : ctx.db.query('tools')
  return q.order('desc')
}

/** Merges lists that are each newest first into one newest-first list. */
async function* newestFirst(sources: AsyncIterable<Doc<'tools'>>[]): AsyncGenerator<Doc<'tools'>> {
  const iterators = sources.map((source) => source[Symbol.asyncIterator]())
  const heads = await Promise.all(iterators.map((iterator) => iterator.next()))
  for (;;) {
    let newest = -1
    for (let i = 0; i < heads.length; i++) {
      if (heads[i].done) continue
      if (newest === -1 || heads[i].value._creationTime > heads[newest].value._creationTime) newest = i
    }
    if (newest === -1) return
    yield heads[newest].value
    heads[newest] = await iterators[newest].next()
  }
}

/** Takes the next item from each list in turn, skipping lists that have run out. */
async function* inTurn(sources: AsyncIterable<Doc<'tools'>>[]): AsyncGenerator<Doc<'tools'>> {
  let live = sources.map((source) => source[Symbol.asyncIterator]())
  while (live.length) {
    const next: typeof live = []
    for (const iterator of live) {
      const head = await iterator.next()
      if (head.done) continue
      yield head.value
      next.push(iterator)
    }
    live = next
  }
}

/**
 * Tools matching the filter, read lazily: only as many documents as the caller iterates.
 * With a search term, best name matches come first; without one (or with a blank one),
 * newest first. Several categories read through the index once each (there are only a
 * handful) and merge: newest first, or with a search, taking each category's next-best
 * match in turn, since search scores can't be compared across queries.
 */
function findTools(ctx: QueryCtx, { categories, search }: ToolFilter): AsyncIterable<Doc<'tools'>> {
  const term = search?.trim().slice(0, SEARCH_MAX) ?? ''
  const wanted = [...new Set(categories ?? [])]
  if (wanted.length <= 1) return inCategory(ctx, wanted[0], term)
  const sources = wanted.map((category) => inCategory(ctx, category, term))
  return term ? inTurn(sources) : newestFirst(sources)
}

/**
 * The first `count` tools from `tools` that pass `keep` (every one, without it). Stops
 * reading as soon as it has them, so fewer than `count` means none are left.
 */
async function firstTools(
  tools: AsyncIterable<Doc<'tools'>>,
  count: number,
  keep: (tool: Doc<'tools'>) => Promise<boolean> = async () => true,
): Promise<Doc<'tools'>[]> {
  const found: Doc<'tools'>[] = []
  if (count <= 0) return found
  for await (const tool of tools) {
    if (!(await keep(tool))) continue
    found.push(tool)
    if (found.length >= count) break
  }
  return found
}

/** Whether a tool is free to borrow now: the public lists show only these. */
async function isAvailable(ctx: QueryCtx, tool: Doc<'tools'>) {
  return (await toolAvailability(ctx, tool._id)) === 'available'
}

/** What anyone may see about a tool. */
async function publicTool(ctx: QueryCtx, tool: Doc<'tools'>): Promise<PublicTool> {
  return { _id: tool._id, name: tool.name, category: tool.category, imageUrl: await toolImageUrl(ctx, tool) }
}

/** A tool as the signed-in views show it. Also used by `bookmarks.myBookmarks`. */
export async function summarize(
  ctx: QueryCtx,
  tool: Doc<'tools'>,
  me: Id<'users'> | undefined,
): Promise<ToolSummary> {
  return {
    _id: tool._id,
    name: tool.name,
    category: tool.category,
    condition: tool.condition,
    description: tool.description,
    imageUrl: await toolImageUrl(ctx, tool),
    availability: await toolAvailability(ctx, tool._id),
    isMine: tool.ownerId === me,
  }
}

/**
 * Available tools for the signed-out landing page, at most `limit` (default 60, up to 500).
 * It reads past tools on loan until it has `limit` or runs out, so a shorter list means
 * there are no more. No auth; never exposes owner details. The feed asks for one more than
 * it shows, to know whether to offer "Load more".
 */
export const listPublic = query({
  args: toolListArgs,
  handler: async (ctx, { limit, ...filter }): Promise<PublicTool[]> => {
    const tools = await firstTools(findTools(ctx, filter), listLimit(limit, PUBLIC_LIMIT), (tool) =>
      isAvailable(ctx, tool),
    )
    return Promise.all(tools.map((tool) => publicTool(ctx, tool)))
  },
})

/**
 * How many tools are available in each category, for the landing page's category list.
 * No auth; counts only. Counts within the newest COUNT_SCAN_LIMIT tools.
 */
export const publicCategoryCounts = query({
  args: {},
  handler: async (ctx): Promise<CategoryCounts> => {
    const byCategory: Record<ToolCategory, number> = {
      power_tools: 0,
      hand_tools: 0,
      garden: 0,
      kitchen: 0,
      camping: 0,
      cleaning: 0,
      other: 0,
    }
    let total = 0
    for (const tool of await ctx.db.query('tools').order('desc').take(COUNT_SCAN_LIMIT)) {
      if ((await toolAvailability(ctx, tool._id)) !== 'available') continue
      byCategory[tool.category] += 1
      total += 1
    }
    return { total, byCategory }
  },
})

/**
 * The board for signed-in neighbors: every tool, newest first, with availability, at most
 * `limit` (default 100, up to 500). The board asks for one more than it shows, to know
 * whether to offer "Load more".
 */
export const list = query({
  args: toolListArgs,
  handler: async (ctx, { limit, ...filter }): Promise<ToolSummary[]> => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) return []
    const me = await getCurrentUser(ctx)
    const tools = await firstTools(findTools(ctx, filter), listLimit(limit, LIST_LIMIT))
    return Promise.all(tools.map((tool) => summarize(ctx, tool, me?._id)))
  },
})

/**
 * Typeahead for the signed-in top bar's search: the best few name matches, on loan or
 * not (like the board), within any picked categories. The search index matches the last
 * word as a prefix, so "cordless dri" finds "Cordless drill". Nothing for a blank search
 * or when signed out.
 */
export const suggest = query({
  args: { search: v.string(), categories: v.optional(v.array(toolCategory)) },
  handler: async (ctx, { search, categories }): Promise<PublicTool[]> => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity || !search.trim()) return []
    const tools = await firstTools(findTools(ctx, { search, categories }), SUGGEST_LIMIT)
    return Promise.all(tools.map((tool) => publicTool(ctx, tool)))
  },
})

/**
 * Suggestions for the signed-out home page's search, as the name is typed: like `suggest`,
 * but no auth, and only available tools, as the public feed (`listPublic`) shows. Picking
 * one opens the tool's page, which asks a signed-out visitor to sign in first (proxy.ts).
 */
export const suggestPublic = query({
  args: { search: v.string(), categories: v.optional(v.array(toolCategory)) },
  handler: async (ctx, { search, categories }): Promise<PublicTool[]> => {
    if (!search.trim()) return []
    const tools = await firstTools(findTools(ctx, { search, categories }), SUGGEST_LIMIT, (tool) =>
      isAvailable(ctx, tool),
    )
    return Promise.all(tools.map((tool) => publicTool(ctx, tool)))
  },
})

/**
 * One tool with its owner's name and Trusted Lender mark, the caller's own pending request,
 * if any, and whether the caller may edit or remove it.
 */
export const get = query({
  args: { toolId: v.id('tools') },
  handler: async (ctx, { toolId }): Promise<ToolDetail | null> => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) return null
    const tool = await ctx.db.get('tools', toolId)
    if (!tool) return null
    const me = await getCurrentUser(ctx)

    let myPendingRequest: ToolDetail['myPendingRequest'] = null
    if (me) {
      const pending = await ctx.db
        .query('loans')
        .withIndex('by_tool_and_status', (q) => q.eq('toolId', toolId).eq('status', 'pending'))
        .collect()
      const mine = pending.find((loan) => loan.borrowerId === me._id)
      if (mine) myPendingRequest = { _id: mine._id, startDate: mine.startDate, endDate: mine.endDate }
    }

    return {
      ...(await summarize(ctx, tool, me?._id)),
      ownerName: await userName(ctx, tool.ownerId),
      ownerTrusted: await isTrustedLender(ctx, tool.ownerId),
      myPendingRequest,
      canEdit: canEditTool(me, tool),
      canRemove: canRemoveTool(me, tool),
    }
  },
})

/** The caller's own tools, newest first, with how many requests await a decision. */
export const myListings = query({
  args: {},
  handler: async (ctx): Promise<MyListing[]> => {
    const me = await getCurrentUser(ctx)
    if (!me) return []
    const tools = await ctx.db
      .query('tools')
      .withIndex('by_owner', (q) => q.eq('ownerId', me._id))
      .order('desc')
      .collect()
    return Promise.all(
      tools.map(async (tool) => {
        const pending = await ctx.db
          .query('loans')
          .withIndex('by_tool_and_status', (q) => q.eq('toolId', tool._id).eq('status', 'pending'))
          .collect()
        return { ...(await summarize(ctx, tool, me._id)), pendingRequestCount: pending.length }
      }),
    )
  },
})

function fail(code: 'invalid_argument' | 'not_found' | 'forbidden' | 'conflict', message: string): never {
  throw new ConvexError({ code, message })
}

function requireLength(field: string, value: string, max: number) {
  if (value.length < 1 || value.length > max) {
    fail('invalid_argument', `${field} must be between 1 and ${max} characters`)
  }
}

/** Trims a listing's name and description and checks their lengths (`invalid_argument`). */
function listingText(args: { name: string; description: string }) {
  const name = args.name.trim()
  const description = args.description.trim()
  requireLength('name', name, NAME_MAX)
  requireLength('description', description, DESCRIPTION_MAX)
  return { name, description }
}

/**
 * Throws `invalid_argument` unless the uploaded file exists and no listing uses it yet. A
 * photo belongs to one listing, so deleting or re-photographing a listing (which deletes
 * the file) never takes another listing's photo with it.
 */
async function requireImage(ctx: MutationCtx, imageId: Id<'_storage'>) {
  if (!(await ctx.db.system.get('_storage', imageId))) fail('invalid_argument', 'image not found')
  const usedBy = await ctx.db
    .query('tools')
    .withIndex('by_image', (q) => q.eq('imageId', imageId))
    .first()
  if (usedBy) fail('invalid_argument', 'image is already in use')
}

/**
 * Deletes a photo a listing has just let go of, unless another listing still uses it or it
 * is already gone. Call it after the listing's own reference is cleared: listings made
 * before `requireImage` checked `by_image` can share a photo.
 */
async function releaseImage(ctx: MutationCtx, imageId: Id<'_storage'>) {
  const stillUsed = await ctx.db
    .query('tools')
    .withIndex('by_image', (q) => q.eq('imageId', imageId))
    .first()
  if (stillUsed) return
  if (await ctx.db.system.get('_storage', imageId)) await ctx.storage.delete(imageId)
}

/**
 * Deletes a listing with what hangs off it: its bookmarks and photo go, and its pending
 * requests are declined (each borrower is told, through n8n). Approved, returned and declined
 * loans stay as history. No permission checks: `remove` and `demo.unseed` decide who may.
 */
export async function deleteListing(ctx: MutationCtx, tool: Doc<'tools'>): Promise<void> {
  const bookmarks = await ctx.db
    .query('bookmarks')
    .withIndex('by_tool', (q) => q.eq('toolId', tool._id))
    .collect()
  await Promise.all(bookmarks.map((bookmark) => ctx.db.delete('bookmarks', bookmark._id)))

  const pending = await ctx.db
    .query('loans')
    .withIndex('by_tool_and_status', (q) => q.eq('toolId', tool._id).eq('status', 'pending'))
    .collect()
  const decidedAt = Date.now()
  await Promise.all(
    pending.map(async (loan) => {
      await ctx.db.patch('loans', loan._id, { status: 'declined', decidedAt })
      // The event carries the tool's name, so it is safe to delete the tool below.
      await scheduleLoanEvent(ctx, loan, 'declined', tool.name)
    }),
  )

  // Delete the tool first so releaseImage only finds other listings' references.
  await ctx.db.delete('tools', tool._id)
  if (tool.imageId) await releaseImage(ctx, tool.imageId)
}

/** The caller's `users` row, created on first use; throws `unauthorized` when signed out. */
async function caller(ctx: MutationCtx): Promise<Doc<'users'>> {
  await upsertCurrentUser(ctx)
  return requireCurrentUser(ctx)
}

/** Lists a tool owned by the caller. Upload the photo first with `files.generateUploadUrl`. */
export const create = mutation({
  args: {
    name: v.string(),
    category: toolCategory,
    condition: toolCondition,
    description: v.string(),
    imageId: v.optional(v.id('_storage')),
  },
  handler: async (ctx, args): Promise<Id<'tools'>> => {
    const ownerId = await upsertCurrentUser(ctx)
    const { name, description } = listingText(args)
    if (args.imageId) await requireImage(ctx, args.imageId)
    return ctx.db.insert('tools', {
      ownerId,
      name,
      category: args.category,
      condition: args.condition,
      description,
      ...(args.imageId ? { imageId: args.imageId } : {}),
    })
  },
})

/**
 * Edits one of the caller's listings. Owner only (`canEditTool`): admins can remove other
 * people's listings but not edit them. `imageId`: left out keeps the photo, `null` removes
 * it, a storage id replaces it. A replaced or removed photo is deleted from storage.
 */
export const update = mutation({
  args: {
    toolId: v.id('tools'),
    name: v.string(),
    category: toolCategory,
    condition: toolCondition,
    description: v.string(),
    imageId: v.optional(v.union(v.id('_storage'), v.null())),
  },
  handler: async (ctx, { toolId, imageId, ...args }): Promise<null> => {
    const user = await caller(ctx)
    const tool = await ctx.db.get('tools', toolId)
    if (!tool) fail('not_found', 'tool not found')
    if (!canEditTool(user, tool)) fail('forbidden', 'only the owner can edit this listing')
    const { name, description } = listingText(args)

    const photoChanges = imageId !== undefined && imageId !== tool.imageId
    if (photoChanges && imageId !== null) await requireImage(ctx, imageId)

    await ctx.db.patch('tools', toolId, {
      name,
      description,
      category: args.category,
      condition: args.condition,
      // Patching a field to undefined removes it.
      ...(photoChanges ? { imageId: imageId ?? undefined } : {}),
    })
    if (photoChanges && tool.imageId) await releaseImage(ctx, tool.imageId)
    return null
  },
})

/**
 * Removes a listing. The owner, or any admin (`canRemoveTool`). The owner can't remove a
 * tool while it is on loan (`conflict`); an admin can. Deletes the tool's bookmarks and
 * photo and declines its pending requests (each borrower is told, through n8n); approved,
 * returned and declined loans stay as history (the lists skip loans whose tool is gone).
 */
export const remove = mutation({
  args: { toolId: v.id('tools') },
  handler: async (ctx, { toolId }): Promise<null> => {
    const user = await caller(ctx)
    const tool = await ctx.db.get('tools', toolId)
    if (!tool) fail('not_found', 'tool not found')
    if (!canRemoveTool(user, tool)) fail('forbidden', 'only the owner or an admin can remove this listing')
    if (!isAdmin(user) && (await toolAvailability(ctx, toolId)) === 'on_loan') {
      fail('conflict', 'this tool is on loan; mark it returned first')
    }

    await deleteListing(ctx, tool)
    return null
  },
})
