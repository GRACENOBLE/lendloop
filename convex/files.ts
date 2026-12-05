import { v } from 'convex/values'
import { mutation, query } from './_generated/server'
import { requireIdentity } from './lib/auth'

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
