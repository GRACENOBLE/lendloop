// @vitest-environment edge-runtime
import { describe, expect, it } from 'vitest'
import type { Doc, Id } from '../_generated/dataModel'
import { isAdmin } from './auth'
import { canEditTool, canRemoveTool } from './permissions'

function user(id: string, role?: Doc<'users'>['role']): Doc<'users'> {
  return {
    _id: id as Id<'users'>,
    _creationTime: 0,
    clerkUserId: `user_${id}`,
    name: id,
    ...(role ? { role } : {}),
  }
}

const owner = user('owner')
const neighbor = user('neighbor', 'user')
const admin = user('admin', 'admin')

const tool: Doc<'tools'> = {
  _id: 'tool1' as Id<'tools'>,
  _creationTime: 0,
  ownerId: owner._id,
  name: 'Cordless drill',
  category: 'power_tools',
  condition: 'good',
  description: 'Two batteries included.',
}

describe('isAdmin', () => {
  it('is true only for a stored admin role', () => {
    expect(isAdmin(admin)).toBe(true)
    expect(isAdmin(neighbor)).toBe(false)
    // No role stored means a regular user.
    expect(isAdmin(owner)).toBe(false)
    expect(isAdmin(null)).toBe(false)
  })
})

describe('canEditTool', () => {
  it('lets only the owner edit', () => {
    expect(canEditTool(owner, tool)).toBe(true)
    expect(canEditTool(neighbor, tool)).toBe(false)
    expect(canEditTool(null, tool)).toBe(false)
  })

  it('does not let an admin edit someone else’s listing', () => {
    expect(canEditTool(admin, tool)).toBe(false)
  })

  it('lets an admin edit their own listing', () => {
    expect(canEditTool(admin, { ...tool, ownerId: admin._id })).toBe(true)
  })
})

describe('canRemoveTool', () => {
  it('lets the owner or an admin remove', () => {
    expect(canRemoveTool(owner, tool)).toBe(true)
    expect(canRemoveTool(admin, tool)).toBe(true)
  })

  it('does not let another neighbor or a signed-out caller remove', () => {
    expect(canRemoveTool(neighbor, tool)).toBe(false)
    expect(canRemoveTool(null, tool)).toBe(false)
  })
})
