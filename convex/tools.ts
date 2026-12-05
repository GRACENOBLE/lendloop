import { ConvexError, v, type Infer } from 'convex/values'
import type { Doc, Id } from './_generated/dataModel'
import { mutation, query, type QueryCtx } from './_generated/server'
import { getCurrentUser, upsertCurrentUser } from './lib/auth'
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
  myPendingRequest: { _id: Id<'loans'>; startDate: string; endDate: string } | null
}

export interface MyListing extends ToolSummary {
  pendingRequestCount: number
}

const PUBLIC_LIMIT = 60
const LIST_LIMIT = 100
// listPublic hides tools on loan, so it reads a wider (still bounded) window to fill a page.
const PUBLIC_SCAN_LIMIT = 300

const NAME_MAX = 80
const DESCRIPTION_MAX = 280

/** Newest tools first, optionally in one category, reading at most `limit` documents. */
function newestTools(ctx: QueryCtx, category: ToolCategory | undefined, limit: number) {
  const q = category
    ? ctx.db.query('tools').withIndex('by_category', (q) => q.eq('category', category))
    : ctx.db.query('tools')
  return q.order('desc').take(limit)
}

async function summarize(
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
  args: { category: v.optional(toolCategory) },
  handler: async (ctx, { category }): Promise<PublicTool[]> => {
    const result: PublicTool[] = []
    for (const tool of await newestTools(ctx, category, PUBLIC_SCAN_LIMIT)) {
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

/** The board for signed-in neighbors: every tool, newest first, with availability. */
export const list = query({
  args: { category: v.optional(toolCategory) },
  handler: async (ctx, { category }): Promise<ToolSummary[]> => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) return []
    const me = await getCurrentUser(ctx)
    const tools = await newestTools(ctx, category, LIST_LIMIT)
    return Promise.all(tools.map((tool) => summarize(ctx, tool, me?._id)))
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

    return {
      ...(await summarize(ctx, tool, me?._id)),
      ownerName: await userName(ctx, tool.ownerId),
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
    if (args.imageId && !(await ctx.db.system.get('_storage', args.imageId))) {
      throw new ConvexError({ code: 'invalid_argument', message: 'image not found' })
    }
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
