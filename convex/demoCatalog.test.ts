// @vitest-environment edge-runtime
import { describe, expect, it } from 'vitest'
import { DEMO_TOOLS, DEMO_USERS } from './demoCatalog'

const CATEGORIES = ['power_tools', 'hand_tools', 'garden', 'kitchen', 'camping', 'cleaning', 'other']

describe('DEMO_USERS', () => {
  it('are demo_ accounts no one can sign in as, each with a distinct name', () => {
    expect(DEMO_USERS.length).toBeGreaterThanOrEqual(10)
    for (const user of DEMO_USERS) expect(user.clerkUserId).toMatch(/^demo_[a-z]+$/)
    expect(new Set(DEMO_USERS.map((user) => user.clerkUserId)).size).toBe(DEMO_USERS.length)
    expect(new Set(DEMO_USERS.map((user) => user.name)).size).toBe(DEMO_USERS.length)
  })
})

describe('DEMO_TOOLS', () => {
  it('has at least 100 tools with distinct names, in every category and condition', () => {
    expect(DEMO_TOOLS.length).toBeGreaterThanOrEqual(100)
    expect(new Set(DEMO_TOOLS.map((tool) => tool.name)).size).toBe(DEMO_TOOLS.length)
    expect(new Set(DEMO_TOOLS.map((tool) => tool.category))).toEqual(new Set(CATEGORIES))
    expect(new Set(DEMO_TOOLS.map((tool) => tool.condition))).toEqual(new Set(['like_new', 'good', 'fair', 'worn']))
  })

  it('gives every tool a demo owner, and every demo user some tools', () => {
    const owners = new Set(DEMO_USERS.map((user) => user.key))
    for (const tool of DEMO_TOOLS) expect(owners, tool.name).toContain(tool.owner)
    for (const user of DEMO_USERS) {
      expect(DEMO_TOOLS.some((tool) => tool.owner === user.key), user.name).toBe(true)
    }
  })

  it('keeps names and descriptions within what the listing form accepts', () => {
    for (const tool of DEMO_TOOLS) {
      expect(tool.name.trim(), tool.name).toBe(tool.name)
      expect(tool.name.length, tool.name).toBeLessThanOrEqual(80)
      expect(tool.description.length, tool.name).toBeGreaterThan(20)
      expect(tool.description.length, tool.name).toBeLessThanOrEqual(280)
    }
  })

  it('uses only CC0 or public-domain photos from Wikimedia Commons, each once', () => {
    for (const { name, image } of DEMO_TOOLS) {
      expect(['CC0', 'Public domain'], name).toContain(image.license)
      // A 960px rendition, or the original when the file is narrower than that.
      expect(image.url, name).toMatch(
        /^https:\/\/(thumb\.wikimedia\.org\/wikipedia\/commons\/thumb\/.+\/960px-[^/?]+|upload\.wikimedia\.org\/wikipedia\/commons\/[0-9a-f]\/[0-9a-f]{2}\/[^/?]+)$/,
      )
      expect(image.source, name).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/)
    }
    expect(new Set(DEMO_TOOLS.map((tool) => tool.image.url)).size).toBe(DEMO_TOOLS.length)
  })
})
