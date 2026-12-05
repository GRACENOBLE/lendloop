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
      role: 'user',
      trustedLender: false,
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

const bob = { ...alice, subject: 'user_bob', email: 'bob@example.com', name: 'Bob' }
const carol = { ...alice, subject: 'user_carol', email: 'carol@example.com', name: 'Carol' }

const drill = {
  name: 'Cordless drill',
  category: 'power_tools' as const,
  condition: 'good' as const,
  description: 'Two batteries included.',
}

/** Alice is an admin; Bob and Carol are plain users. */
async function withAdmin() {
  const t = convexTest(schema, modules)
  const asAlice = t.withIdentity(alice)
  const asBob = t.withIdentity(bob)
  const asCarol = t.withIdentity(carol)
  await asAlice.mutation(api.users.store, {})
  await t.mutation(internal.users.setRole, { email: 'alice@example.com', role: 'admin' })
  const bobId = await asBob.mutation(api.users.store, {})
  const carolId = await asCarol.mutation(api.users.store, {})
  return { t, asAlice, asBob, asCarol, bobId, carolId }
}

describe('users.setRole (internal)', () => {
  it('makes a user an admin, and back', async () => {
    const { t, asAlice } = await withAdmin()
    expect((await asAlice.query(api.users.me, {}))?.role).toBe('admin')
    await t.mutation(internal.users.setRole, { email: 'alice@example.com', role: 'user' })
    expect((await asAlice.query(api.users.me, {}))?.role).toBe('user')
  })

  it('throws not_found for an email nobody has signed in with', async () => {
    const t = convexTest(schema, modules)
    await expect(
      t.mutation(internal.users.setRole, { email: 'nobody@example.com', role: 'admin' }),
    ).rejects.toThrow(/not_found|no user/)
  })

  it('keeps the role when the user signs in again', async () => {
    const { asAlice } = await withAdmin()
    await asAlice.mutation(api.users.store, {})
    await asAlice.mutation(api.users.updateMe, { name: 'Alice A' })
    expect((await asAlice.query(api.users.me, {}))?.role).toBe('admin')
  })
})

describe('users.setTrustedLender', () => {
  it('lets an admin mark and unmark a lender', async () => {
    const { t, asAlice, asBob, bobId } = await withAdmin()
    await asAlice.mutation(api.users.setTrustedLender, { userId: bobId, trusted: true })
    expect((await asBob.query(api.users.me, {}))?.trustedLender).toBe(true)
    await asAlice.mutation(api.users.setTrustedLender, { userId: bobId, trusted: false })
    expect((await t.run((ctx) => ctx.db.get('users', bobId)))?.trustedLender).toBe(false)
  })

  it('is forbidden to plain users, even for themselves', async () => {
    const { asBob, asCarol, bobId } = await withAdmin()
    await expect(asBob.mutation(api.users.setTrustedLender, { userId: bobId, trusted: true })).rejects.toThrow(
      'only an admin can do this',
    )
    await expect(asCarol.mutation(api.users.setTrustedLender, { userId: bobId, trusted: true })).rejects.toThrow(
      'only an admin can do this',
    )
  })

  it('requires sign-in', async () => {
    const { t, bobId } = await withAdmin()
    await expect(t.mutation(api.users.setTrustedLender, { userId: bobId, trusted: true })).rejects.toThrow(
      'missing or invalid token',
    )
  })

  it('throws not_found for a deleted user', async () => {
    const { asAlice, asBob, bobId } = await withAdmin()
    await asBob.mutation(api.users.deleteMe, {})
    await expect(asAlice.mutation(api.users.setTrustedLender, { userId: bobId, trusted: true })).rejects.toThrow(
      'user not found',
    )
  })
})

describe('users.lenders', () => {
  it('lists users with listings (and trusted ones), most listings first, for admins', async () => {
    const { asAlice, asBob, asCarol, bobId, carolId } = await withAdmin()
    await asBob.mutation(api.tools.create, drill)
    await asCarol.mutation(api.tools.create, drill)
    await asCarol.mutation(api.tools.create, { ...drill, name: 'Ladder' })

    const lenders = await asAlice.query(api.users.lenders, {})
    expect(lenders.map((l) => [l.name, l.listingCount, l.trustedLender])).toEqual([
      ['Carol', 2, false],
      ['Bob', 1, false],
    ])
    expect(lenders[0]).toMatchObject({ _id: carolId, email: 'carol@example.com' })

    await asAlice.mutation(api.users.setTrustedLender, { userId: bobId, trusted: true })
    expect((await asAlice.query(api.users.lenders, {})).find((l) => l._id === bobId)?.trustedLender).toBe(true)
  })

  it('is forbidden to plain users and signed-out callers', async () => {
    const { t, asBob } = await withAdmin()
    await expect(asBob.query(api.users.lenders, {})).rejects.toThrow('only an admin can do this')
    await expect(t.query(api.users.lenders, {})).rejects.toThrow('missing or invalid token')
  })
})
