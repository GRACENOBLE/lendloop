// @vitest-environment edge-runtime
import { convexTest } from 'convex-test'
import { describe, expect, it } from 'vitest'
import { api } from './_generated/api'
import schema from './schema'
import { modules } from './test.setup'

const identity = (subject: string) => ({
  subject,
  issuer: 'https://securetoken.google.com/test-project',
  name: subject,
})

describe('notifications.registerFcmToken', () => {
  it('stores the token against the caller, creating their user row', async () => {
    const t = convexTest(schema, modules)
    await t.withIdentity(identity('alice')).mutation(api.notifications.registerFcmToken, {
      token: 'tok-1',
      platform: 'web',
    })
    const { users, tokens } = await t.run(async (ctx) => ({
      users: await ctx.db.query('users').collect(),
      tokens: await ctx.db.query('fcmTokens').collect(),
    }))
    expect(users).toHaveLength(1)
    expect(tokens).toEqual([expect.objectContaining({ token: 'tok-1', platform: 'web', userId: users[0]!._id })])
  })

  it('is idempotent for the same token', async () => {
    const t = convexTest(schema, modules)
    const asAlice = t.withIdentity(identity('alice'))
    const first = await asAlice.mutation(api.notifications.registerFcmToken, { token: 'tok-1', platform: 'web' })
    const second = await asAlice.mutation(api.notifications.registerFcmToken, { token: 'tok-1', platform: 'web' })
    expect(second).toEqual(first)
    expect(await t.run((ctx) => ctx.db.query('fcmTokens').collect())).toHaveLength(1)
  })

  it('moves a token to whoever registered it last', async () => {
    const t = convexTest(schema, modules)
    await t.withIdentity(identity('alice')).mutation(api.notifications.registerFcmToken, { token: 'shared', platform: 'web' })
    await t.withIdentity(identity('bob')).mutation(api.notifications.registerFcmToken, { token: 'shared', platform: 'web' })
    const owner = await t.run(async (ctx) => {
      const token = await ctx.db.query('fcmTokens').unique()
      return (await ctx.db.get(token!.userId))?.firebaseUid
    })
    expect(owner).toBe('bob')
  })

  it('rejects unauthenticated callers and empty tokens', async () => {
    const t = convexTest(schema, modules)
    await expect(t.mutation(api.notifications.registerFcmToken, { token: 'x', platform: 'web' })).rejects.toThrow()
    await expect(
      t.withIdentity(identity('alice')).mutation(api.notifications.registerFcmToken, { token: '', platform: 'web' }),
    ).rejects.toThrow('token must not be empty')
  })
})
