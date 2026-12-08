// @vitest-environment edge-runtime
import { convexTest } from 'convex-test'
import { describe, expect, it } from 'vitest'
import { api, internal } from './_generated/api'
import schema from './schema'
import { modules } from './test.setup'

const alice = {
  subject: 'user_alice',
  issuer: 'https://test.clerk.accounts.dev',
  email: 'alice@example.com',
  name: 'Alice',
  pictureUrl: 'https://example.com/alice.png',
}

describe('users', () => {
  it('me returns null when signed out', async () => {
    const t = convexTest(schema, modules)
    expect(await t.query(api.users.me, {})).toBeNull()
  })

  it('me falls back to token claims before the user is stored', async () => {
    const t = convexTest(schema, modules)
    expect(await t.withIdentity(alice).query(api.users.me, {})).toEqual({
      uid: 'user_alice',
      email: 'alice@example.com',
      displayName: 'Alice',
      photoUrl: 'https://example.com/alice.png',
      isAdmin: false,
      trustedLender: false,
    })
  })

  it('me reports the stored admin role and trusted-lender mark', async () => {
    const t = convexTest(schema, modules)
    const asAlice = t.withIdentity(alice)
    await asAlice.mutation(api.users.store, {})
    expect(await asAlice.query(api.users.me, {})).toMatchObject({ isAdmin: false, trustedLender: false })

    await t.mutation(internal.admin.setRole, { clerkUserId: alice.subject, role: 'admin' })
    await t.run(async (ctx) => {
      const user = await ctx.db
        .query('users')
        .withIndex('by_clerk_user_id', (q) => q.eq('clerkUserId', alice.subject))
        .unique()
      if (user) await ctx.db.patch('users', user._id, { trustedLender: true })
    })
    expect(await asAlice.query(api.users.me, {})).toMatchObject({ isAdmin: true, trustedLender: true })
  })

  it('store and updateMe never change the stored role or trusted-lender mark', async () => {
    const t = convexTest(schema, modules)
    const asAlice = t.withIdentity(alice)
    await asAlice.mutation(api.users.store, {})
    await t.mutation(internal.admin.setRole, { clerkUserId: alice.subject, role: 'admin' })
    await t.run(async (ctx) => {
      const user = await ctx.db.query('users').unique()
      if (user) await ctx.db.patch('users', user._id, { trustedLender: true })
    })

    await asAlice.mutation(api.users.store, {})
    await t.withIdentity({ ...alice, name: 'Someone Else' }).mutation(api.users.store, {})
    await asAlice.mutation(api.users.updateMe, { name: 'Alice B' })

    expect(await t.run((ctx) => ctx.db.query('users').unique())).toMatchObject({
      role: 'admin',
      trustedLender: true,
    })
  })

  it('store creates the user once and refreshes claims on later calls', async () => {
    const t = convexTest(schema, modules)
    const asAlice = t.withIdentity(alice)
    const id = await asAlice.mutation(api.users.store, {})
    const again = await t
      .withIdentity({ ...alice, email: 'new@example.com' })
      .mutation(api.users.store, {})

    expect(again).toEqual(id)
    const users = await t.run((ctx) => ctx.db.query('users').collect())
    expect(users).toHaveLength(1)
    expect(users[0]).toMatchObject({ clerkUserId: 'user_alice', name: 'Alice', email: 'new@example.com' })
  })

  it('store rejects unauthenticated callers', async () => {
    const t = convexTest(schema, modules)
    await expect(t.mutation(api.users.store, {})).rejects.toThrow()
  })

  it('updateMe changes the display name and keeps it across store calls', async () => {
    const t = convexTest(schema, modules)
    const asAlice = t.withIdentity(alice)
    await asAlice.mutation(api.users.updateMe, { name: '  Alice B  ' })
    await asAlice.mutation(api.users.store, {})
    expect((await asAlice.query(api.users.me, {}))?.displayName).toBe('Alice B')
  })

  describe('a name stored from a token without one', () => {
    // A token with no name or email claim, as when Clerk's session token lacks them.
    const bare = { subject: alice.subject, issuer: alice.issuer }

    it('stores the placeholder, then takes the real name and email once the token has them', async () => {
      const t = convexTest(schema, modules)
      await t.withIdentity(bare).mutation(api.users.store, {})
      expect((await t.withIdentity(bare).query(api.users.me, {}))?.displayName).toBe('User')

      await t.withIdentity(alice).mutation(api.users.store, {})
      expect(await t.withIdentity(alice).query(api.users.me, {})).toMatchObject({
        displayName: 'Alice',
        email: 'alice@example.com',
      })
    })

    it('replaces a name that was only the email address', async () => {
      const t = convexTest(schema, modules)
      const emailOnly = { ...bare, email: alice.email }
      await t.withIdentity(emailOnly).mutation(api.users.store, {})
      expect((await t.withIdentity(emailOnly).query(api.users.me, {}))?.displayName).toBe('alice@example.com')

      await t.withIdentity(alice).mutation(api.users.store, {})
      expect((await t.withIdentity(alice).query(api.users.me, {}))?.displayName).toBe('Alice')
    })

    it('keeps the placeholder while the token still has no name', async () => {
      const t = convexTest(schema, modules)
      await t.withIdentity(bare).mutation(api.users.store, {})
      await t.withIdentity(bare).mutation(api.users.store, {})
      expect((await t.withIdentity(bare).query(api.users.me, {}))?.displayName).toBe('User')
    })

    it('ignores a blank name claim, as Clerk sends for an account with no first or last name', async () => {
      const t = convexTest(schema, modules)
      const blankName = { ...alice, name: '  ' }
      await t.withIdentity(blankName).mutation(api.users.store, {})
      expect((await t.withIdentity(blankName).query(api.users.me, {}))?.displayName).toBe('alice@example.com')
      await t.withIdentity(blankName).mutation(api.users.store, {})
      expect((await t.withIdentity(blankName).query(api.users.me, {}))?.displayName).toBe('alice@example.com')
    })

    it('never replaces a name the user chose', async () => {
      const t = convexTest(schema, modules)
      await t.withIdentity(bare).mutation(api.users.store, {})
      await t.withIdentity(bare).mutation(api.users.updateMe, { name: 'Ally' })
      await t.withIdentity(alice).mutation(api.users.store, {})
      expect((await t.withIdentity(alice).query(api.users.me, {}))?.displayName).toBe('Ally')
    })
  })

  it('updateMe rejects a blank name', async () => {
    const t = convexTest(schema, modules)
    await expect(t.withIdentity(alice).mutation(api.users.updateMe, { name: '   ' })).rejects.toThrow(
      'name must not be empty',
    )
  })

  it('deleteMe removes the user and their push tokens only', async () => {
    const t = convexTest(schema, modules)
    const asAlice = t.withIdentity(alice)
    const asBob = t.withIdentity({ ...alice, subject: 'user_bob' })
    await asAlice.mutation(api.notifications.registerFcmToken, { token: 'alice-token', platform: 'web' })
    await asBob.mutation(api.notifications.registerFcmToken, { token: 'bob-token', platform: 'web' })

    await asAlice.mutation(api.users.deleteMe, {})

    const { users, tokens } = await t.run(async (ctx) => ({
      users: await ctx.db.query('users').collect(),
      tokens: await ctx.db.query('fcmTokens').collect(),
    }))
    expect(users.map((u) => u.clerkUserId)).toEqual(['user_bob'])
    expect(tokens.map((t) => t.token)).toEqual(['bob-token'])
  })

  it("deleteMe removes the user's bookmarks", async () => {
    const t = convexTest(schema, modules)
    const asAlice = t.withIdentity(alice)
    const asBob = t.withIdentity({ ...alice, subject: 'user_bob' })
    const toolId = await asBob.mutation(api.tools.create, {
      name: 'Cordless drill',
      category: 'power_tools',
      condition: 'good',
      description: 'Two batteries included.',
    })
    await asAlice.mutation(api.bookmarks.add, { toolId })
    await asBob.mutation(api.bookmarks.add, { toolId })

    await asAlice.mutation(api.users.deleteMe, {})

    expect(await t.run((ctx) => ctx.db.query('bookmarks').collect())).toHaveLength(1)
    expect(await asBob.query(api.bookmarks.myBookmarkIds, {})).toEqual([toolId])
  })
})
