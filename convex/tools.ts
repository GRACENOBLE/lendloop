import { ConvexError, v, type Infer } from 'convex/values'
import type { Doc, Id } from './_generated/dataModel'
import { mutation, query, type MutationCtx, type QueryCtx } from './_generated/server'
import { getCurrentUser, isAdmin, requireUser, upsertCurrentUser } from './lib/auth'
import { toolAvailability, toolImageUrl, userName, type Availability } from './lib/lending'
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
  /** The owner was marked a Trusted Lender by an admin. */
  ownerTrusted: boolean
  /** The caller may remove this listing: its owner, or an admin. `isMine` alone allows editing. */
  canRemove: boolean
  myPendingRequest: { _id: Id<'loans'>; startDate: string; endDate: string } | null
}

export interface MyListing extends ToolSummary {
  pendingRequestCount: number
}

export interface CategoryCounts {
  total: number
  byCategory: Record<ToolCategory, number>
}

const PUBLIC_LIMIT = 60
const LIST_LIMIT = 100
// listPublic hides tools on loan, so it reads a wider (still bounded) window to fill a page.
const PUBLIC_SCAN_LIMIT = 300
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

/** Tools in one category (or any, when undefined), reading at most `limit` documents. */
function findInCategory(ctx: QueryCtx, category: ToolCategory | undefined, term: string, limit: number) {
  if (term) {
    return ctx.db
      .query('tools')
      .withSearchIndex('search_name', (q) => {
        const matching = q.search('name', term)
        return category ? matching.eq('category', category) : matching
      })
      .take(limit)
  }
  const q = category
    ? ctx.db.query('tools').withIndex('by_category', (q) => q.eq('category', category))
    : ctx.db.query('tools')
  return q.order('desc').take(limit)
}

/**
 * Tools matching the filter, at most `limit` of them. With a search term, best name
 * matches come first; without one (or with a blank one), newest first. Several categories
 * read through the index once each (there are only a handful) and merge: newest first,
 * or with a search, taking each category's next-best match in turn, since search scores
 * can't be compared across queries.
 */
async function findTools(ctx: QueryCtx, { categories, search }: ToolFilter, limit: number) {
  const term = search?.trim().slice(0, SEARCH_MAX) ?? ''
  const wanted = [...new Set(categories ?? [])]
  if (wanted.length <= 1) return findInCategory(ctx, wanted[0], term, limit)

  const perCategory = await Promise.all(wanted.map((category) => findInCategory(ctx, category, term, limit)))
  if (!term) {
    return perCategory
      .flat()
      .sort((a, b) => b._creationTime - a._creationTime)
      .slice(0, limit)
  }
  const merged: Doc<'tools'>[] = []
  for (let rank = 0; merged.length < limit && perCategory.some((tools) => rank < tools.length); rank++) {
    for (const tools of perCategory) if (rank < tools.length && merged.length < limit) merged.push(tools[rank])
  }
  return merged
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

/** Available tools for the signed-out landing page. No auth; never exposes owner details. */
export const listPublic = query({
  args: toolFilterArgs,
  handler: async (ctx, filter): Promise<PublicTool[]> => {
    const result: PublicTool[] = []
    for (const tool of await findTools(ctx, filter, PUBLIC_SCAN_LIMIT)) {
      if (result.length >= PUBLIC_LIMIT) break
      if ((await toolAvailability(ctx, tool._id)) !== 'available') continue
      result.push({
        _id: tool._id,
        name: tool.name,
        category: tool.category,
        imageUrl: await toolImageUrl(ctx, tool),
      })
    }
    return result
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

/** The board for signed-in neighbors: every tool, newest first, with availability. */
export const list = query({
  args: toolFilterArgs,
  handler: async (ctx, filter): Promise<ToolSummary[]> => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) return []
    const me = await getCurrentUser(ctx)
    const tools = await findTools(ctx, filter, LIST_LIMIT)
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
    const tools = await findTools(ctx, { search, categories }, SUGGEST_LIMIT)
    return Promise.all(
      tools.map(async (tool) => ({
        _id: tool._id,
        name: tool.name,
        category: tool.category,
        imageUrl: await toolImageUrl(ctx, tool),
      })),
    )
  },
})

/** One tool with its owner's name and the caller's own pending request, if any. */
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

    const owner = await ctx.db.get('users', tool.ownerId)
    return {
      ...(await summarize(ctx, tool, me?._id)),
      ownerName: await userName(ctx, tool.ownerId),
      ownerTrusted: owner?.trustedLender ?? false,
      canRemove: tool.ownerId === me?._id || isAdmin(me),
      myPendingRequest,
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

/**
 * A photo must exist and belong to no other tool: removing or re-photographing a tool
 * deletes its file, so a shared file would vanish from the other listing.
 */
async function requireFreeImage(ctx: MutationCtx, imageId: Id<'_storage'>, toolId?: Id<'tools'>) {
  if (!(await ctx.db.system.get('_storage', imageId))) {
    throw new ConvexError({ code: 'invalid_argument', message: 'image not found' })
  }
  const holder = await ctx.db
    .query('tools')
    .withIndex('by_image', (q) => q.eq('imageId', imageId))
    .first()
  if (holder && holder._id !== toolId) {
    throw new ConvexError({ code: 'invalid_argument', message: 'image is in use by another listing' })
  }
}

async function loadTool(ctx: MutationCtx, toolId: Id<'tools'>): Promise<Doc<'tools'>> {
  const tool = await ctx.db.get('tools', toolId)
  if (!tool) throw new ConvexError({ code: 'not_found', message: 'tool not found' })
  return tool
}

function requireLength(field: string, value: string, max: number) {
  if (value.length < 1 || value.length > max) {
    throw new ConvexError({
      code: 'invalid_argument',
      message: `${field} must be between 1 and ${max} characters`,
    })
  }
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
    const name = args.name.trim()
    const description = args.description.trim()
    requireLength('name', name, NAME_MAX)
    requireLength('description', description, DESCRIPTION_MAX)
    if (args.imageId) await requireFreeImage(ctx, args.imageId)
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
 * The owner edits their listing. Admins can't edit other people's listings, only remove them.
 * `imageId`: leave it out to keep the photo, pass `null` to remove it, or a new upload to
 * replace it. A replaced or removed photo's file is deleted.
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
    const me = await requireUser(ctx)
    const tool = await loadTool(ctx, toolId)
    if (tool.ownerId !== me._id) {
      throw new ConvexError({ code: 'forbidden', message: 'only the owner can edit this listing' })
    }
    const name = args.name.trim()
    const description = args.description.trim()
    requireLength('name', name, NAME_MAX)
    requireLength('description', description, DESCRIPTION_MAX)
    if (imageId) await requireFreeImage(ctx, imageId, toolId)

    await ctx.db.patch('tools', toolId, {
      name,
      category: args.category,
      condition: args.condition,
      description,
      // undefined in a patch removes the field.
      ...(imageId !== undefined ? { imageId: imageId ?? undefined } : {}),
    })
    if (imageId !== undefined && tool.imageId && tool.imageId !== imageId) {
      await ctx.storage.delete(tool.imageId)
    }
    return null
  },
})

/**
 * Removes a listing with its requests and loans, bookmarks and photo. Its owner may remove it
 * unless it is on loan; an admin may remove any listing, on loan or not.
 */
export const remove = mutation({
  args: { toolId: v.id('tools') },
  handler: async (ctx, { toolId }): Promise<null> => {
    const me = await requireUser(ctx)
    const tool = await loadTool(ctx, toolId)
    const admin = isAdmin(me)
    if (tool.ownerId !== me._id && !admin) {
      throw new ConvexError({ code: 'forbidden', message: 'only the owner or an admin can remove this listing' })
    }
    if (!admin && (await toolAvailability(ctx, toolId)) === 'on_loan') {
      throw new ConvexError({
        code: 'conflict',
        message: 'this tool is on loan; mark it returned before removing it',
      })
    }

    const loans = await ctx.db
      .query('loans')
      .withIndex('by_tool_and_status', (q) => q.eq('toolId', toolId))
      .collect()
    const bookmarks = await ctx.db
      .query('bookmarks')
      .withIndex('by_tool', (q) => q.eq('toolId', toolId))
      .collect()
    await Promise.all([...loans, ...bookmarks].map((doc) => ctx.db.delete(doc._id)))
    if (tool.imageId) await ctx.storage.delete(tool.imageId)
    await ctx.db.delete('tools', toolId)
    return null
  },
})
