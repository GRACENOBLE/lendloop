import { v } from 'convex/values'
import { internal } from './_generated/api'
import { internalMutation, mutation, query } from './_generated/server'
import { requireIdentity } from './lib/auth'

/** How long an upload may sit unattached before `sweepOrphanUploads` deletes it. */
export const ORPHAN_GRACE_MS = 24 * 60 * 60 * 1000
/** Files `sweepOrphanUploads` looks at per run; it reschedules itself for the next batch. */
export const SWEEP_BATCH_SIZE = 100

/** Short-lived URL the client POSTs a file to; the response body is `{ storageId }`. */
export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireIdentity(ctx)
    return ctx.storage.generateUploadUrl()
  },
})

/** Public serving URL for an uploaded file, or null if it does not exist. */
export const getUrl = query({
  args: { storageId: v.id('_storage') },
  handler: async (ctx, { storageId }) => ctx.storage.getUrl(storageId),
})

/**
 * Deletes uploads no listing uses (a cancelled form, a photo replaced before saving) once
 * they are older than ORPHAN_GRACE_MS. Only `tools.imageId` references storage. Reads files
 * oldest first, SWEEP_BATCH_SIZE at a time, and stops at the first file inside the grace
 * period; after a full batch with more to read it schedules itself with the next cursor.
 * Returns how many files this batch deleted. Run by `crons.ts`.
 */
export const sweepOrphanUploads = internalMutation({
  args: { cursor: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, { cursor }): Promise<number> => {
    const cutoff = Date.now() - ORPHAN_GRACE_MS
    const { page, isDone, continueCursor } = await ctx.db.system
      .query('_storage')
      .order('asc')
      .paginate({ cursor: cursor ?? null, numItems: SWEEP_BATCH_SIZE })

    let deleted = 0
    for (const file of page) {
      if (file._creationTime >= cutoff) return deleted
      const usedBy = await ctx.db
        .query('tools')
        .withIndex('by_image', (q) => q.eq('imageId', file._id))
        .first()
      if (usedBy) continue
      await ctx.storage.delete(file._id)
      deleted++
    }

    if (!isDone && page.length === SWEEP_BATCH_SIZE) {
      await ctx.scheduler.runAfter(0, internal.files.sweepOrphanUploads, { cursor: continueCursor })
    }
    return deleted
  },
})
