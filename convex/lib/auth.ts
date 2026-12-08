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

/**
 * True when the stored user has the admin role. The role is read only from the `users` row
 * (looked up through the caller's verified identity), never from arguments or token claims.
 */
export function isAdmin(user: Pick<Doc<'users'>, 'role'> | null): boolean {
  return user?.role === 'admin'
}

/** The caller's `users` row, or throws `unauthorized` when signed out or not stored yet. */
export async function requireCurrentUser(ctx: QueryCtx | MutationCtx): Promise<Doc<'users'>> {
  await requireIdentity(ctx)
  const user = await getCurrentUser(ctx)
  if (!user) throw new ConvexError({ code: 'unauthorized', message: 'user not found; sign in again' })
  return user
}

/** The caller's `users` row if they are an admin; throws `unauthorized` or `forbidden` otherwise. */
export async function requireAdmin(ctx: QueryCtx | MutationCtx): Promise<Doc<'users'>> {
  const user = await requireCurrentUser(ctx)
  if (!isAdmin(user)) throw new ConvexError({ code: 'forbidden', message: 'only an admin can do this' })
  return user
}

/** Stored as the name when the token has neither a name nor an email claim. */
const PLACEHOLDER_NAME = 'User'

/**
 * Creates or refreshes the caller's `users` row from their token claims and returns its id.
 * A passed `name` (from `updateMe`) is always written. Otherwise the token's name is stored
 * on insert, and later replaces the stored name only while that is a fallback (the
 * placeholder or the email address), so a token that lacked the name claim heals on the
 * next sign-in without overwriting a name the user chose.
 * Never writes `role` or `trustedLender`, so a sign-in can't grant or clear them.
 */
export async function upsertCurrentUser(ctx: MutationCtx, name?: string) {
  const identity = await requireIdentity(ctx)
  const fields = {
    clerkUserId: identity.subject,
    email: identity.email,
    photoUrl: identity.pictureUrl,
  }
  // Clerk sends an empty full_name for an account with no first or last name.
  const tokenName = identity.name?.trim() || undefined
  const existing = await getCurrentUser(ctx)
  if (existing) {
    const isFallback = existing.name === PLACEHOLDER_NAME || existing.name === existing.email
    const newName = name ?? (isFallback ? tokenName : undefined)
    await ctx.db.patch(existing._id, { ...fields, ...(newName !== undefined ? { name: newName } : {}) })
    return existing._id
  }
  return ctx.db.insert('users', {
    ...fields,
    name: name ?? tokenName ?? identity.email ?? PLACEHOLDER_NAME,
  })
}
