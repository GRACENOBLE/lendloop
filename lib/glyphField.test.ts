import { describe, expect, it } from 'vitest'
import {
  CURSOR_STRENGTH,
  GLYPH_LEVELS,
  cursorLift,
  fieldAt,
  glyphFor,
  glyphLevel,
  hash3,
  iconStrokes,
  noise3,
  steadyOffset,
  toolFor,
} from './glyphField'
import { DrillIcon, HammerIcon } from '@hugeicons/core-free-icons'

describe('hash3', () => {
  it('is deterministic and stays in [0, 1)', () => {
    expect(hash3(3, -7, 11)).toBe(hash3(3, -7, 11))
    for (let i = -50; i < 50; i++) {
      const h = hash3(i, i * 3, -i)
      expect(h).toBeGreaterThanOrEqual(0)
      expect(h).toBeLessThan(1)
    }
  })
})

describe('noise3', () => {
  it('equals the lattice hash on lattice points', () => {
    expect(noise3(2, 5, 1)).toBeCloseTo(hash3(2, 5, 1))
  })

  it('changes smoothly between them', () => {
    expect(Math.abs(noise3(2.5, 5.5, 1.5) - noise3(2.51, 5.5, 1.5))).toBeLessThan(0.02)
  })
})

describe('fieldAt', () => {
  it('stays in [0, 1] and is the same for the same cell and time', () => {
    for (let c = 0; c < 40; c++) {
      const v = fieldAt(c, c * 2, c / 3)
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThanOrEqual(1)
    }
    expect(fieldAt(10, 4, 2.5)).toBe(fieldAt(10, 4, 2.5))
  })

  it('drifts with time, so the pattern changes', () => {
    let changed = 0
    for (let c = 0; c < 50; c++) if (glyphLevel(fieldAt(c, 7, 0)) !== glyphLevel(fieldAt(c, 7, 20))) changed++
    expect(changed).toBeGreaterThan(5)
  })

  it('lights about a quarter of the grid: clusters, not a carpet', () => {
    let lit = 0
    let total = 0
    for (let t = 0; t < 40; t += 9) {
      for (let r = 0; r < 40; r++) {
        for (let c = 0; c < 100; c++) {
          if (glyphLevel(fieldAt(c, r, t)) >= 0) lit++
          total++
        }
      }
    }
    expect(lit / total).toBeGreaterThan(0.15)
    expect(lit / total).toBeLessThan(0.4)
  })
})

describe('cursorLift', () => {
  it('is full at the cursor, eases off, and is gone at the radius', () => {
    expect(cursorLift(0, 0, 100)).toBe(1)
    expect(cursorLift(50, 0, 100)).toBeCloseTo(0.5)
    expect(cursorLift(30, 40, 100)).toBeGreaterThan(cursorLift(60, 80, 99))
    expect(cursorLift(100, 0, 100)).toBe(0)
    expect(cursorLift(300, 0, 100)).toBe(0)
  })

  it('is strong enough to light a patch even where the field is empty', () => {
    expect(glyphLevel(0.4 + CURSOR_STRENGTH)).toBeGreaterThanOrEqual(2)
  })
})

describe('glyphLevel', () => {
  it('maps values to levels, faintest first, and leaves low values empty', () => {
    expect(glyphLevel(0)).toBe(-1)
    expect(glyphLevel(GLYPH_LEVELS[0].min - 0.001)).toBe(-1)
    GLYPH_LEVELS.forEach(({ min }, level) => expect(glyphLevel(min)).toBe(level))
    expect(glyphLevel(1.4)).toBe(GLYPH_LEVELS.length - 1)
  })

  it('shows brighter glyphs at higher levels', () => {
    const alphas = GLYPH_LEVELS.map((level) => level.alpha)
    expect([...alphas].sort((a, b) => a - b)).toEqual(alphas)
  })
})

describe('glyphFor', () => {
  it('shows a dot at the faintest level', () => {
    expect(glyphFor(0, 4, 9, 1)).toBe('·')
  })

  it('shows mostly × with some + above it, reshuffled over time', () => {
    const now = Array.from({ length: 200 }, (_, c) => glyphFor(2, c, 3, 0))
    const plus = now.filter((g) => g === '+').length
    expect(plus).toBeGreaterThan(20)
    expect(plus).toBeLessThan(100)
    expect(now.every((g) => g === '+' || g === '×')).toBe(true)
    const later = Array.from({ length: 200 }, (_, c) => glyphFor(2, c, 3, 5))
    expect(later).not.toEqual(now)
  })
})

describe('toolFor', () => {
  it('leaves the faintest level a dot (-1), so blobs still fade out at their edges', () => {
    expect(toolFor(0, 4, 9, 1, 6)).toBe(-1)
  })

  it('picks one of the tools for a lit cell, all of them across the grid', () => {
    const picks = Array.from({ length: 300 }, (_, c) => toolFor(2, c, 7, 0, 6))
    expect(picks.every((t) => Number.isInteger(t) && t >= 0 && t < 6)).toBe(true)
    expect(new Set(picks).size).toBe(6)
  })

  it('keeps a cell on its tool for a few seconds, then swaps some', () => {
    const at = (time: number) => Array.from({ length: 200 }, (_, c) => toolFor(3, c, 2, time, 6))
    expect(at(1)).toEqual(at(0))
    expect(at(12)).not.toEqual(at(0))
  })
})

describe('iconStrokes', () => {
  it("reads an icon's paths and stroke widths, in its 24-unit box", () => {
    const strokes = iconStrokes(HammerIcon)
    expect(strokes.length).toBe(HammerIcon.length)
    for (const { d, width } of strokes) {
      expect(d).toMatch(/^M/)
      expect(width).toBe(1.5)
    }
    expect(iconStrokes(DrillIcon).length).toBeGreaterThan(1)
  })

  it('skips anything that is not a path', () => {
    expect(iconStrokes([['circle', { cx: 12, cy: 12, r: 4 }]] as never)).toEqual([])
  })
})

describe('steadyOffset', () => {
  it('shifts the values so that the given share reaches the faintest level', () => {
    const values = Array.from({ length: 100 }, (_, i) => i / 100)
    const offset = steadyOffset(values, 0.25)
    const lit = values.filter((v) => v + offset >= GLYPH_LEVELS[0].min).length
    expect(lit).toBe(25)
  })

  it('is 0 for no values', () => {
    expect(steadyOffset([], 0.25)).toBe(0)
  })

  it('keeps the lit share steady as the field drifts, where on its own it swings from empty to half', () => {
    const cols = 72
    const rows = 25
    const share = (time: number, steady: boolean) => {
      const values = Array.from({ length: cols * rows }, (_, i) => fieldAt(i % cols, Math.floor(i / cols), time))
      const offset = steady ? steadyOffset(values) : 0
      return values.filter((v) => v + offset >= GLYPH_LEVELS[0].min).length / values.length
    }
    const times = Array.from({ length: 25 }, (_, i) => i * 5)
    const raw = times.map((t) => share(t, false))
    expect(Math.min(...raw)).toBeLessThan(0.05)
    expect(Math.max(...raw)).toBeGreaterThan(0.45)
    for (const t of times) expect(share(t, true)).toBeCloseTo(0.26, 2)
  })
})
