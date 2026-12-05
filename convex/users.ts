import { ConvexError, v } from 'convex/values'
import type { Id } from './_generated/dataModel'
import { internalMutation, mutation, query } from './_generated/server'
import { getCurrentUser, requireAdmin, requireIdentity, roleOf, upsertCurrentUser, type Role } from './lib/auth'
import { role } from './schema'

export type { Role }

export interface UserProfile {
  uid: string
  email: string | null
  displayName: string
  photoUrl: string | null
  /** What the UI may offer. The functions check the role again themselves. */
  role: Role
  trustedLender: boolean
}

/** A neighbor with listings, as the admins' Lenders page shows them. */
export interface Lender {
  _id: Id<'users'>
  name: string
  email: string | null
  photoUrl: string | null
  listingCount: number
  trustedLender: boolean
}

// lenders reads at most this many users and counts at most this many listings each.
const LENDER_SCAN_LIMIT = 500
const LISTING_COUNT_LIMIT = 1000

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
      role: roleOf(user),
      trustedLender: user?.trustedLender ?? false,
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

/**
 * Grants or takes away a role. Internal: run it from the Convex dashboard or CLI, e.g.
 * `npx convex run users:setRole '{"email":"you@example.com","role":"admin"}'`. The user must
 * have signed in once, so their row exists.
 */
export const setRole = internalMutation({
  args: { email: v.string(), role },
  handler: async (ctx, { email, role }): Promise<Id<'users'>> => {
    const matches = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', email.trim()))
      .take(2)
    if (matches.length === 0) throw new ConvexError({ code: 'not_found', message: `no user with email ${email}` })
    if (matches.length > 1) throw new ConvexError({ code: 'conflict', message: `several users have email ${email}` })
    await ctx.db.patch('users', matches[0]._id, { role })
    return matches[0]._id
  },
})

/** Admin only: marks a lender as a "Trusted Lender", or clears the mark. */
export const setTrustedLender = mutation({
  args: { userId: v.id('users'), trusted: v.boolean() },
  handler: async (ctx, { userId, trusted }): Promise<null> => {
    await requireAdmin(ctx)
    if (!(await ctx.db.get('users', userId))) throw new ConvexError({ code: 'not_found', message: 'user not found' })
    await ctx.db.patch('users', userId, { trustedLender: trusted })
    return null
  },
})

/**
 * Admin only: neighbors with at least one listing, and anyone already trusted, most listings
 * first. Reads at most LENDER_SCAN_LIMIT users.
 */
export const lenders = query({
  args: {},
  handler: async (ctx): Promise<Lender[]> => {
    await requireAdmin(ctx)
    const users = await ctx.db.query('users').take(LENDER_SCAN_LIMIT)
    const rows = await Promise.all(
      users.map(async (user): Promise<Lender> => {
        const listings = await ctx.db
          .query('tools')
          .withIndex('by_owner', (q) => q.eq('ownerId', user._id))
          .take(LISTING_COUNT_LIMIT)
        return {
          _id: user._id,
          name: user.name,
          email: user.email ?? null,
          photoUrl: user.photoUrl ?? null,
          listingCount: listings.length,
          trustedLender: user.trustedLender ?? false,
        }
      }),
    )
    return rows
      .filter((row) => row.listingCount > 0 || row.trustedLender)
      .sort((a, b) => b.listingCount - a.listingCount || a.name.localeCompare(b.name))
  },
})
