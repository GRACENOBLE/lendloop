import { ConvexError } from 'convex/values'
import type { UserIdentity } from 'convex/server'
import type { MutationCtx, QueryCtx } from '../_generated/server'

/** Returns the caller's verified identity, or throws `unauthorized`. */
export async function requireIdentity(ctx: QueryCtx | MutationCtx): Promise<UserIdentity> {
  const identity = await ctx.auth.getUserIdentity()
  if (!identity) throw new ConvexError({ code: 'unauthorized', message: 'missing or invalid token' })
  return identity
}

/** Looks up the caller's `users` row by Clerk user id; null if they have not been stored yet. */
export async function getCurrentUser(ctx: QueryCtx | MutationCtx) {
  const identity = await ctx.auth.getUserIdentity()
  if (!identity) return null
  return ctx.db
    .query('users')
    .withIndex('by_clerk_user_id', (q) => q.eq('clerkUserId', identity.subject))
    .unique()
}

/** Creates or refreshes the caller's `users` row from their token claims and returns its id. */
export async function upsertCurrentUser(ctx: MutationCtx, name?: string) {
  const identity = await requireIdentity(ctx)
  const fields = {
    clerkUserId: identity.subject,
    email: identity.email,
    photoUrl: identity.pictureUrl,
  }
  const existing = await getCurrentUser(ctx)
  if (existing) {
    await ctx.db.patch(existing._id, { ...fields, ...(name !== undefined ? { name } : {}) })
    return existing._id
  }
  return ctx.db.insert('users', {
    ...fields,
    name: name ?? identity.name ?? identity.email ?? 'User',
  })
}
