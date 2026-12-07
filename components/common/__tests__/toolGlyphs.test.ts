import { describe, expect, it } from 'vitest'
import { iconStrokes } from '@/lib/glyphField'
import { TOOL_CELL_REM, TOOL_GLYPHS } from '../toolGlyphs'

describe('TOOL_GLYPHS', () => {
  it('is a handful of tools, each drawable as paths', () => {
    expect(TOOL_GLYPHS.length).toBeGreaterThanOrEqual(5)
    for (const icon of TOOL_GLYPHS) expect(iconStrokes(icon).length).toBeGreaterThan(0)
  })

  it('needs bigger cells than the marks', () => {
    expect(TOOL_CELL_REM).toBe(1.25)
  })
})
