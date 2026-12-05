import { ConvexError } from 'convex/values'
import type { UserIdentity } from 'convex/server'
import type { Doc } from '../_generated/dataModel'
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

export type Role = 'admin' | 'user'

/** A user's role. Rows without one, and callers without a row, are plain users. */
export function roleOf(user: Doc<'users'> | null): Role {
  return user?.role ?? 'user'
}

export function isAdmin(user: Doc<'users'> | null): boolean {
  return roleOf(user) === 'admin'
}

/**
 * The caller's `users` row, created or refreshed from their token first. Throws
 * `unauthorized` when signed out. For mutations that need the caller's role.
 */
export async function requireUser(ctx: MutationCtx): Promise<Doc<'users'>> {
  const id = await upsertCurrentUser(ctx)
  const user = await ctx.db.get('users', id)
  if (!user) throw new ConvexError({ code: 'unauthorized', message: 'user not found' })
  return user
}

/**
 * The caller's `users` row if they are an admin. Throws `unauthorized` when signed out and
 * `forbidden` for everyone else. The role is read from the database, never from arguments
 * or the client.
 */
export async function requireAdmin(ctx: QueryCtx | MutationCtx): Promise<Doc<'users'>> {
  await requireIdentity(ctx)
  const user = await getCurrentUser(ctx)
  if (!user || !isAdmin(user)) {
    throw new ConvexError({ code: 'forbidden', message: 'only an admin can do this' })
  }
  return user
}
