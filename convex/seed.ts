import type { Infer } from 'convex/values'
import type { Id } from './_generated/dataModel'
import { internalMutation } from './_generated/server'
import type { toolCategory, toolCondition } from './schema'

type SeedResult = { skipped: true } | { skipped: false; users: number; tools: number; loans: number }

type SeedUserKey = 'amara' | 'ben' | 'chen'

const SEED_USERS: Record<SeedUserKey, { clerkUserId: string; name: string }> = {
  amara: { clerkUserId: 'seed_amara', name: 'Amara Okafor' },
  ben: { clerkUserId: 'seed_ben', name: 'Ben Carter' },
  chen: { clerkUserId: 'seed_chen', name: 'Chen Wei' },
}

const SEED_TOOLS: {
  owner: SeedUserKey
  name: string
  category: Infer<typeof toolCategory>
  condition: Infer<typeof toolCondition>
  description: string
}[] = [
  {
    owner: 'amara',
    name: 'Cordless drill',
    category: 'power_tools',
    condition: 'good',
    description: '18V with two batteries and a small bit set. Charger lives in the case.',
  },
  {
    owner: 'amara',
    name: 'Stand mixer',
    category: 'kitchen',
    condition: 'like_new',
    description: 'Comes with the dough hook, whisk and paddle. Great for holiday baking.',
  },
  {
    owner: 'amara',
    name: 'Hedge trimmer',
    category: 'garden',
    condition: 'fair',
    description: 'Electric, 50 cm blade. Needs an extension cord for the back of most yards.',
  },
  {
    owner: 'amara',
    name: 'Carpet cleaner',
    category: 'cleaning',
    condition: 'good',
    description: 'Upright shampooer. Bring your own solution; please empty the tank after.',
  },
  {
    owner: 'ben',
    name: 'Four-person tent',
    category: 'camping',
    condition: 'good',
    description: 'Pops up in ten minutes. Rain fly and stakes included, one pole has tape on it.',
  },
  {
    owner: 'ben',
    name: 'Claw hammer and nail set',
    category: 'hand_tools',
    condition: 'worn',
    description: 'Old faithful. The grip is worn smooth but it still drives nails fine.',
  },
  {
    owner: 'ben',
    name: 'Circular saw',
    category: 'power_tools',
    condition: 'fair',
    description: '7¼-inch blade, recently sharpened. Safety glasses come with it.',
  },
  {
    owner: 'ben',
    name: 'Folding ladder',
    category: 'other',
    condition: 'good',
    description: 'Six-foot aluminum step ladder. Fits in most hatchbacks.',
  },
  {
    owner: 'chen',
    name: 'Pressure washer',
    category: 'cleaning',
    condition: 'like_new',
    description: 'Electric, 2000 PSI. Perfect for decks and patios.',
  },
  {
    owner: 'chen',
    name: 'Socket wrench set',
    category: 'hand_tools',
    condition: 'good',
    description: 'Metric and imperial sockets in a labelled case. Please count them on return.',
  },
  {
    owner: 'chen',
    name: 'Camping stove',
    category: 'camping',
    condition: 'worn',
    description: 'Two-burner propane stove. Works well; the lid hinge is a little loose.',
  },
  {
    owner: 'chen',
    name: 'Wheelbarrow',
    category: 'garden',
    condition: 'fair',
    description: 'Steel tub, air tire. Handy for mulch day.',
  },
]

/** `YYYY-MM-DD` in UTC, `offset` days from `now`. */
function isoDay(now: number, offset: number) {
  return new Date(now + offset * 86_400_000).toISOString().slice(0, 10)
}

/**
 * Fills the dev database with neighbors, tools and a couple of loans.
 * Run with `npx convex run seed:seed`. Safe to re-run: does nothing if already seeded.
 */
export const seed = internalMutation({
  args: {},
  handler: async (ctx): Promise<SeedResult> => {
    const existing = await ctx.db
      .query('users')
      .withIndex('by_clerk_user_id', (q) => q.eq('clerkUserId', SEED_USERS.amara.clerkUserId))
      .unique()
    if (existing) return { skipped: true }

    const users = {} as Record<SeedUserKey, Id<'users'>>
    for (const key of Object.keys(SEED_USERS) as SeedUserKey[]) {
      users[key] = await ctx.db.insert('users', SEED_USERS[key])
    }

    const tools = new Map<string, { id: Id<'tools'>; ownerId: Id<'users'> }>()
    for (const { owner, ...tool } of SEED_TOOLS) {
      const ownerId = users[owner]
      tools.set(tool.name, { id: await ctx.db.insert('tools', { ...tool, ownerId }), ownerId })
    }

    const toolNamed = (name: string) => {
      const tool = tools.get(name)
      if (!tool) throw new Error(`seed tool missing: ${name}`)
      return tool
    }
    const now = Date.now()
    const lent = toolNamed('Cordless drill') // Amara's, borrowed by Ben
    const asked = toolNamed('Four-person tent') // Ben's, requested by Chen
    await ctx.db.insert('loans', {
      toolId: lent.id,
      ownerId: lent.ownerId,
      borrowerId: users.ben,
      startDate: isoDay(now, -1),
      endDate: isoDay(now, 3),
      status: 'approved',
      decidedAt: now,
    })
    await ctx.db.insert('loans', {
      toolId: asked.id,
      ownerId: asked.ownerId,
      borrowerId: users.chen,
      startDate: isoDay(now, 5),
      endDate: isoDay(now, 8),
      status: 'pending',
    })

    return { skipped: false, users: Object.keys(users).length, tools: tools.size, loans: 2 }
  },
})
