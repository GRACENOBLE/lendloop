import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'

export const platform = v.union(v.literal('android'), v.literal('ios'), v.literal('web'))

export default defineSchema({
  users: defineTable({
    // Clerk user id (the JWT `sub` claim, e.g. user_2abc…)
    clerkUserId: v.string(),
    name: v.string(),
    email: v.optional(v.string()),
    photoUrl: v.optional(v.string()),
  }).index('by_clerk_user_id', ['clerkUserId']),

  fcmTokens: defineTable({
    userId: v.id('users'),
    token: v.string(),
    platform,
  })
    .index('by_token', ['token'])
    .index('by_user', ['userId']),
})
