import { defineSchema, defineTable } from 'convex/server'
import { v } from 'convex/values'

export const platform = v.union(v.literal('android'), v.literal('ios'), v.literal('web'))

export const toolCategory = v.union(
  v.literal('power_tools'),
  v.literal('hand_tools'),
  v.literal('garden'),
  v.literal('kitchen'),
  v.literal('camping'),
  v.literal('cleaning'),
  v.literal('other'),
)

export const toolCondition = v.union(
  v.literal('like_new'),
  v.literal('good'),
  v.literal('fair'),
  v.literal('worn'),
)

export const loanStatus = v.union(
  v.literal('pending'),
  v.literal('approved'),
  v.literal('declined'),
  v.literal('returned'),
)

// What a user may do. A missing role means 'user'; only `users.setRole` (internal) grants 'admin'.
export const role = v.union(v.literal('admin'), v.literal('user'))

export default defineSchema({
  users: defineTable({
    // Clerk user id (the JWT `sub` claim, e.g. user_2abc…)
    clerkUserId: v.string(),
    name: v.string(),
    email: v.optional(v.string()),
    photoUrl: v.optional(v.string()),
    role: v.optional(role),
    // Set by an admin (`users.setTrustedLender`); shown as a "Trusted Lender" badge.
    trustedLender: v.optional(v.boolean()),
  })
    .index('by_clerk_user_id', ['clerkUserId'])
    .index('by_email', ['email']),

  fcmTokens: defineTable({
    userId: v.id('users'),
    token: v.string(),
    platform,
  })
    .index('by_token', ['token'])
    .index('by_user', ['userId']),

  tools: defineTable({
    ownerId: v.id('users'),
    name: v.string(),
    category: toolCategory,
    condition: toolCondition,
    description: v.string(),
    imageId: v.optional(v.id('_storage')),
  })
    .index('by_owner', ['ownerId'])
    .index('by_category', ['category'])
    // A photo belongs to one tool, so removing the tool can delete the file.
    .index('by_image', ['imageId'])
    .searchIndex('search_name', { searchField: 'name', filterFields: ['category'] }),

  // A borrow request; it becomes a loan once the owner approves it.
  loans: defineTable({
    toolId: v.id('tools'),
    // Denormalized from the tool so an owner's incoming requests read through one index.
    ownerId: v.id('users'),
    borrowerId: v.id('users'),
    startDate: v.string(), // YYYY-MM-DD
    endDate: v.string(), // YYYY-MM-DD
    status: loanStatus,
    decidedAt: v.optional(v.number()),
    returnedAt: v.optional(v.number()),
  })
    .index('by_tool_and_status', ['toolId', 'status'])
    .index('by_borrower', ['borrowerId'])
    .index('by_owner', ['ownerId'])
    // Admins' view of every loan, optionally one status at a time.
    .index('by_status', ['status']),

  // A tool a signed-in user saved for later. At most one per user and tool.
  bookmarks: defineTable({
    userId: v.id('users'),
    toolId: v.id('tools'),
  })
    // by_user lists a user's bookmarks in the order they were made;
    // by_user_and_tool finds one bookmark.
    .index('by_user', ['userId'])
    .index('by_user_and_tool', ['userId', 'toolId'])
    // Removing a tool removes its bookmarks.
    .index('by_tool', ['toolId']),
})
