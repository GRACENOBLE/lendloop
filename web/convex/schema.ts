import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'

export const platform = v.union(v.literal('android'), v.literal('ios'), v.literal('web'))

export default defineSchema({
  users: defineTable({
    // Firebase UID (the JWT `sub` claim)
    firebaseUid: v.string(),
    name: v.string(),
    email: v.optional(v.string()),
    photoUrl: v.optional(v.string()),
  }).index('by_firebase_uid', ['firebaseUid']),

  fcmTokens: defineTable({
    userId: v.id('users'),
    token: v.string(),
    platform,
  })
    .index('by_token', ['token'])
    .index('by_user', ['userId']),
})
