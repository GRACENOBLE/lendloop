import { v } from 'convex/values'
import { mutation, query } from './_generated/server'
import { getCurrentUser, isAdmin, requireIdentity, upsertCurrentUser } from './lib/auth'

export interface UserProfile {
  uid: string
  email: string | null
  displayName: string
  photoUrl: string | null
  /** The stored role is admin. False until `store` has run. */
  isAdmin: boolean
  /** An admin marked this user a Trusted Lender. False until stored. */
  trustedLender: boolean
}

/**
 * The signed-in user's profile. Falls back to token claims until `store` has run,
 * and returns null when signed out.
 */
export const me = query({
  args: {},
  handler: async (ctx): Promise<UserProfile | null> => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) return null
    const user = await getCurrentUser(ctx)
    return {
      uid: identity.subject,
      email: user?.email ?? identity.email ?? null,
      displayName: user?.name ?? identity.name ?? identity.email ?? 'User',
      photoUrl: user?.photoUrl ?? identity.pictureUrl ?? null,
      isAdmin: isAdmin(user),
      trustedLender: user?.trustedLender === true,
    }
  },
})

/** Creates or refreshes the caller's user row from their Clerk token claims. Call after sign-in. */
export const store = mutation({
  args: {},
  handler: async (ctx) => upsertCurrentUser(ctx),
})

export const updateMe = mutation({
  args: { name: v.string() },
  handler: async (ctx, { name }) => {
    const trimmed = name.trim()
    if (!trimmed) throw new Error('name must not be empty')
    return upsertCurrentUser(ctx, trimmed)
  },
})

/** Deletes the caller's user row and their push tokens. The Clerk account itself is untouched. */
export const deleteMe = mutation({
  args: {},
  handler: async (ctx) => {
    await requireIdentity(ctx)
    const user = await getCurrentUser(ctx)
    if (!user) return
    const tokens = await ctx.db
      .query('fcmTokens')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect()
    await Promise.all(tokens.map((t) => ctx.db.delete(t._id)))
    const bookmarks = await ctx.db
      .query('bookmarks')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect()
    await Promise.all(bookmarks.map((b) => ctx.db.delete(b._id)))
    await ctx.db.delete(user._id)
  },
})
