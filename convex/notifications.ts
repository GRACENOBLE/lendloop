import { v } from 'convex/values'
import { mutation } from './_generated/server'
import { upsertCurrentUser } from './lib/auth'
import { platform } from './schema'

/** Saves a device's FCM registration token for the caller. A token moves to whoever registered it last. */
export const registerFcmToken = mutation({
  args: { token: v.string(), platform },
  handler: async (ctx, { token, platform }) => {
    if (!token) throw new Error('token must not be empty')
    const userId = await upsertCurrentUser(ctx)
    const existing = await ctx.db
      .query('fcmTokens')
      .withIndex('by_token', (q) => q.eq('token', token))
      .unique()
    if (existing) {
      await ctx.db.patch(existing._id, { userId, platform })
      return existing._id
    }
    return ctx.db.insert('fcmTokens', { userId, token, platform })
  },
})
