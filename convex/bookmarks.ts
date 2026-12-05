import { ConvexError, v } from 'convex/values'
import type { Id } from './_generated/dataModel'
import { mutation, query, type MutationCtx, type QueryCtx } from './_generated/server'
import { getCurrentUser, requireIdentity, upsertCurrentUser } from './lib/auth'
import { summarize, type ToolSummary } from './tools'

// Reads are bounded; a neighbor is not expected to save more tools than this.
const BOOKMARK_LIMIT = 500

function findBookmark(ctx: QueryCtx | MutationCtx, userId: Id<'users'>, toolId: Id<'tools'>) {
  return ctx.db
    .query('bookmarks')
    .withIndex('by_user_and_tool', (q) => q.eq('userId', userId).eq('toolId', toolId))
    .unique()
}

/** The caller's bookmarks, most recent first. */
function myBookmarkRows(ctx: QueryCtx, userId: Id<'users'>) {
  return ctx.db
    .query('bookmarks')
    .withIndex('by_user', (q) => q.eq('userId', userId))
    .order('desc')
    .take(BOOKMARK_LIMIT)
}

/** Bookmarks a tool for the caller. Signed-in only; bookmarking twice keeps one bookmark. */
export const add = mutation({
  args: { toolId: v.id('tools') },
  handler: async (ctx, { toolId }) => {
    const userId = await upsertCurrentUser(ctx)
    if (!(await ctx.db.get('tools', toolId))) {
      throw new ConvexError({ code: 'not_found', message: 'tool not found' })
    }
    if (await findBookmark(ctx, userId, toolId)) return
    await ctx.db.insert('bookmarks', { userId, toolId })
  },
})

/** Removes the caller's bookmark on a tool, if there is one. Signed-in only. */
export const remove = mutation({
  args: { toolId: v.id('tools') },
  handler: async (ctx, { toolId }) => {
    await requireIdentity(ctx)
    const me = await getCurrentUser(ctx)
    if (!me) return
    const bookmark = await findBookmark(ctx, me._id, toolId)
    if (bookmark) await ctx.db.delete(bookmark._id)
  },
})

/** Ids of the tools the caller bookmarked, so cards can show their state. Empty when signed out. */
export const myBookmarkIds = query({
  args: {},
  handler: async (ctx): Promise<Id<'tools'>[]> => {
    const me = await getCurrentUser(ctx)
    if (!me) return []
    return (await myBookmarkRows(ctx, me._id)).map((bookmark) => bookmark.toolId)
  },
})

/** The caller's bookmarked tools, most recently bookmarked first. Deleted tools are skipped. */
export const myBookmarks = query({
  args: {},
  handler: async (ctx): Promise<ToolSummary[]> => {
    const me = await getCurrentUser(ctx)
    if (!me) return []
    const tools = await Promise.all(
      (await myBookmarkRows(ctx, me._id)).map((bookmark) => ctx.db.get('tools', bookmark.toolId)),
    )
    return Promise.all(
      tools.filter((tool) => tool !== null).map((tool) => summarize(ctx, tool, me._id)),
    )
  },
})
