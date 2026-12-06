// @vitest-environment edge-runtime
import { convexTest } from 'convex-test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import { ORPHAN_GRACE_MS, SWEEP_BATCH_SIZE } from './files'
import schema from './schema'
import { modules } from './test.setup'

const alice = { subject: 'user_alice', issuer: 'https://test.clerk.accounts.dev', name: 'Alice' }

describe('files', () => {
  it('generateUploadUrl requires sign-in', async () => {
    const t = convexTest(schema, modules)
    await expect(t.mutation(api.files.generateUploadUrl, {})).rejects.toThrow()
    const url = await t
      .withIdentity({ subject: 'alice', issuer: 'https://test.clerk.accounts.dev' })
      .mutation(api.files.generateUploadUrl, {})
    expect(typeof url).toBe('string')
  })

  it('getUrl returns a URL for a stored file', async () => {
    const t = convexTest(schema, modules)
    const storageId = await t.run((ctx) => ctx.storage.store(new Blob(['hello'])))
    expect(await t.query(api.files.getUrl, { storageId })).toEqual(expect.any(String))
  })
})

describe('files.sweepOrphanUploads', () => {
  const start = new Date('2026-06-01T00:00:00Z').getTime()

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(start)
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  /** Uploads `count` files, as the photo picker does before the listing is saved. */
  function upload(t: ReturnType<typeof convexTest>, count = 1) {
    return t.run(async (ctx) => {
      const ids: Id<'_storage'>[] = []
      for (let i = 0; i < count; i++) ids.push(await ctx.storage.store(new Blob([`img ${i}`])))
      return ids
    })
  }

  function exists(t: ReturnType<typeof convexTest>, storageId: Id<'_storage'>) {
    return t.run(async (ctx) => (await ctx.db.system.get('_storage', storageId)) !== null)
  }

  function fileCount(t: ReturnType<typeof convexTest>) {
    return t.run(async (ctx) => (await ctx.db.system.query('_storage').collect()).length)
  }

  function scheduledCount(t: ReturnType<typeof convexTest>) {
    return t.run(async (ctx) => (await ctx.db.system.query('_scheduled_functions').collect()).length)
  }

  function pastGracePeriod() {
    vi.setSystemTime(Date.now() + ORPHAN_GRACE_MS + 1)
  }

  it('deletes an old upload that no listing uses', async () => {
    const t = convexTest(schema, modules)
    const [orphan] = await upload(t)
    pastGracePeriod()

    expect(await t.mutation(internal.files.sweepOrphanUploads, {})).toBe(1)
    expect(await exists(t, orphan)).toBe(false)
  })

  it('keeps an old photo that a listing uses', async () => {
    const t = convexTest(schema, modules)
    const [photo] = await upload(t)
    await t.withIdentity(alice).mutation(api.tools.create, {
      name: 'Cordless drill',
      category: 'power_tools',
      condition: 'good',
      description: 'Two batteries included.',
      imageId: photo,
    })
    pastGracePeriod()

    expect(await t.mutation(internal.files.sweepOrphanUploads, { cursor: null })).toBe(0)
    expect(await exists(t, photo)).toBe(true)
  })

  it('keeps a recent upload that may still be attached', async () => {
    const t = convexTest(schema, modules)
    const [old] = await upload(t)
    pastGracePeriod()
    const [recent] = await upload(t)
    vi.setSystemTime(Date.now() + ORPHAN_GRACE_MS - 60_000)

    expect(await t.mutation(internal.files.sweepOrphanUploads, {})).toBe(1)
    expect(await exists(t, old)).toBe(false)
    expect(await exists(t, recent)).toBe(true)
  })

  it('continues across batches through the scheduler', async () => {
    const t = convexTest(schema, modules)
    const total = SWEEP_BATCH_SIZE * 2 + 5
    await upload(t, total)
    pastGracePeriod()

    expect(await t.mutation(internal.files.sweepOrphanUploads, {})).toBe(SWEEP_BATCH_SIZE)
    expect(await fileCount(t)).toBe(total - SWEEP_BATCH_SIZE)
    await t.finishAllScheduledFunctions(vi.runAllTimers)
    expect(await fileCount(t)).toBe(0)
  })

  it('stops at the first recent upload without scheduling another batch', async () => {
    const t = convexTest(schema, modules)
    await upload(t, 10)
    pastGracePeriod()
    await upload(t, SWEEP_BATCH_SIZE)

    expect(await t.mutation(internal.files.sweepOrphanUploads, {})).toBe(10)
    expect(await scheduledCount(t)).toBe(0)
    expect(await fileCount(t)).toBe(SWEEP_BATCH_SIZE)
  })

  it('does not reschedule when it reaches the end', async () => {
    const t = convexTest(schema, modules)
    await upload(t, 3)
    pastGracePeriod()

    expect(await t.mutation(internal.files.sweepOrphanUploads, {})).toBe(3)
    expect(await scheduledCount(t)).toBe(0)
  })
})
