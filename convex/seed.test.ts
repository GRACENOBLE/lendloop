// @vitest-environment edge-runtime
import { convexTest } from 'convex-test'
import { describe, expect, it } from 'vitest'
import { api, internal } from './_generated/api'
import schema from './schema'
import { modules } from './test.setup'

describe('seed', () => {
  it('creates users, tools across every category, one approved loan and one pending request', async () => {
    const t = convexTest(schema, modules)
    const result = await t.mutation(internal.seed.seed, {})
    expect(result).toEqual({ skipped: false, users: 3, tools: expect.any(Number), loans: 2 })

    const { users, tools, loans } = await t.run(async (ctx) => ({
      users: await ctx.db.query('users').collect(),
      tools: await ctx.db.query('tools').collect(),
      loans: await ctx.db.query('loans').collect(),
    }))
    expect(users.map((u) => u.clerkUserId).sort()).toEqual(['seed_amara', 'seed_ben', 'seed_chen'])
    expect(users.map((u) => u.name).sort()).toEqual(['Amara Okafor', 'Ben Carter', 'Chen Wei'])
    expect(tools).toHaveLength(result.skipped ? 0 : result.tools)
    expect(tools.length).toBeGreaterThanOrEqual(10)
    expect(new Set(tools.map((x) => x.category))).toEqual(
      new Set(['power_tools', 'hand_tools', 'garden', 'kitchen', 'camping', 'cleaning', 'other']),
    )
    expect(new Set(tools.map((x) => x.condition))).toEqual(new Set(['like_new', 'good', 'fair', 'worn']))
    expect(new Set(tools.map((x) => x.ownerId)).size).toBe(3)
    expect(loans.map((l) => l.status).sort()).toEqual(['approved', 'pending'])
    for (const l of loans) {
      const tool = tools.find((x) => x._id === l.toolId)
      expect(tool?.ownerId).toBe(l.ownerId)
      expect(l.borrowerId).not.toBe(l.ownerId)
    }

    // The seeded data is valid for the public API: one tool is on loan.
    const listed = await t.query(api.tools.listPublic, {})
    expect(listed).toHaveLength(tools.length - 1)
  })

  it('is idempotent', async () => {
    const t = convexTest(schema, modules)
    await t.mutation(internal.seed.seed, {})
    expect(await t.mutation(internal.seed.seed, {})).toEqual({ skipped: true })
    const counts = await t.run(async (ctx) => ({
      users: (await ctx.db.query('users').collect()).length,
      tools: (await ctx.db.query('tools').collect()).length,
      loans: (await ctx.db.query('loans').collect()).length,
    }))
    expect(counts).toEqual({ users: 3, tools: expect.any(Number), loans: 2 })
    expect(counts.tools).toBeGreaterThanOrEqual(10)
  })
})
