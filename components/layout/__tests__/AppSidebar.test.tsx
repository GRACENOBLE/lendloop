import { describe, expect, it, vi } from 'vitest'

vi.mock('@clerk/nextjs', () => ({ UserButton: () => null }))

import { navItems } from '../AppSidebar'

describe('AppSidebar navItems', () => {
  it('puts the lending pages first, then dashboard and settings', () => {
    expect(navItems.map(({ title, url }) => [title, url])).toEqual([
      ['Board', '/tools'],
      ['My listings', '/listings'],
      ['My requests', '/requests'],
      ['Bookmarks', '/bookmarks'],
      ['Incoming requests', '/incoming'],
      ['Dashboard', '/dashboard'],
      ['Settings', '/settings'],
    ])
    for (const item of navItems) expect(item.icon).toBeTruthy()
  })
})
