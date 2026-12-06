// @vitest-environment edge-runtime
import { describe, expect, it } from 'vitest'
import { SEED_TOOLS } from './seed'
import { SEED_IMAGES } from './seedImages'

describe('SEED_IMAGES', () => {
  it('has exactly one photo for every seeded tool, and none for other tools', () => {
    for (const { name } of SEED_TOOLS) {
      expect(SEED_IMAGES.filter((image) => image.tool === name), name).toHaveLength(1)
    }
    expect(SEED_IMAGES.map((image) => image.tool).sort()).toEqual(SEED_TOOLS.map((tool) => tool.name).sort())
  })

  it('points at 1280px Wikimedia Commons renditions with a source page and license', () => {
    for (const image of SEED_IMAGES) {
      expect(image.url).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/Special:FilePath\/.+\?width=1280$/)
      expect(image.source).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/)
      expect(image.author).not.toBe('')
      expect(image.license).not.toBe('')
      if (image.licenseUrl !== null) expect(image.licenseUrl).toMatch(/^https:\/\/creativecommons\.org\//)
    }
  })
})
