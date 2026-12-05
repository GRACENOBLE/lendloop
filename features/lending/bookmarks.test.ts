import { describe, expect, it } from 'vitest'
import type { Id } from '@/convex/_generated/dataModel'
import { BOOKMARK_PARAM, signInToBookmarkUrl } from './bookmarks'

const toolId = 'jd7f3c2kx0b9q8w1m6v5n4p3r2s1t0a1' as Id<'tools'>

describe('signInToBookmarkUrl', () => {
  it("sends the visitor to sign in, then back to the tool's page asking to bookmark it", () => {
    const url = new URL(signInToBookmarkUrl(toolId, 'https://lendloop.test'), 'https://lendloop.test')
    expect(url.pathname).toBe('/login')
    expect(url.searchParams.get('redirect_url')).toBe(
      `https://lendloop.test/tools/${toolId}?${BOOKMARK_PARAM}=1`,
    )
  })
})
