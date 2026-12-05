// @vitest-environment edge-runtime
import { convexTest } from 'convex-test'
import { describe, expect, it } from 'vitest'
import { api } from './_generated/api'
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
