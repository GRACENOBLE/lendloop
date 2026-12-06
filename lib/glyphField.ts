/**
 * The maths behind GlyphField (components/common/GlyphField.tsx): a smooth noise field
 * over a grid of cells that drifts with time, a soft lift around the cursor, and which
 * glyph a cell shows for a value. Pure and deterministic, so it is unit tested; the
 * component only draws.
 */

/** A pseudo-random number in [0, 1) for an integer lattice point. */
export function hash3(x: number, y: number, z: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

const smooth = (t: number) => t * t * (3 - 2 * t)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Smooth 3D value noise in [0, 1]: random values on the integer lattice, blended between. */
export function noise3(x: number, y: number, z: number): number {
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const z0 = Math.floor(z)
  const tx = smooth(x - x0)
  const ty = smooth(y - y0)
  const tz = smooth(z - z0)
  const corner = (dx: number, dy: number, dz: number) => hash3(x0 + dx, y0 + dy, z0 + dz)
  const near = lerp(lerp(corner(0, 0, 0), corner(1, 0, 0), tx), lerp(corner(0, 1, 0), corner(1, 1, 0), tx), ty)
  const far = lerp(lerp(corner(0, 0, 1), corner(1, 0, 1), tx), lerp(corner(0, 1, 1), corner(1, 1, 1), tx), ty)
  return lerp(near, far, tz)
}

/** How much the field moves per second: the blobs grow, fade and wander slowly. */
const DRIFT = 0.12

/**
 * The field at cell (col, row) at `time` seconds, in [0, 1]: blobs about a dozen cells
 * across, with finer detail on top so their edges break up into scattered glyphs.
 */
export function fieldAt(col: number, row: number, time: number): number {
  const broad = noise3(col * 0.085, row * 0.085, time * DRIFT)
  const fine = noise3(col * 0.23 + 31.7, row * 0.23 - 12.3, time * DRIFT * 2.2)
  return broad * 0.72 + fine * 0.28
}

/** 1 at the cursor, easing to 0 at `radius` and beyond. */
export function cursorLift(dx: number, dy: number, radius: number): number {
  const d = Math.hypot(dx, dy) / radius
  return d >= 1 ? 0 : smooth(1 - d)
}

/** How far the cursor raises the field at its center: enough to light a patch anywhere. */
export const CURSOR_STRENGTH = 0.5

/** The glyph levels, faintest first: the value a cell needs, and how strongly it shows. */
export const GLYPH_LEVELS = [
  { min: 0.6, alpha: 0.18 },
  { min: 0.65, alpha: 0.38 },
  { min: 0.7, alpha: 0.62 },
  { min: 0.76, alpha: 0.9 },
] as const

/** The highest level a value reaches, or -1 for an empty cell. */
export function glyphLevel(value: number): number {
  for (let level = GLYPH_LEVELS.length - 1; level >= 0; level--) {
    if (value >= GLYPH_LEVELS[level].min) return level
  }
  return -1
}

export const GLYPHS = ['·', '+', '×'] as const
export type Glyph = (typeof GLYPHS)[number]

/** How often a lit cell may switch between + and ×, per second. */
const FLICKER = 2

/**
 * The glyph a lit cell shows: a dot at the faintest level, otherwise mostly × with some +,
 * reshuffled a couple of times a second so the pattern keeps changing.
 */
export function glyphFor(level: number, col: number, row: number, time: number): Glyph {
  if (level <= 0) return '·'
  return hash3(col, row, Math.floor(time * FLICKER)) < 0.28 ? '+' : '×'
}

/** How often a lit cell may swap its tool, per second: slower than the marks' flicker. */
const TOOL_SWAP = 0.2

/**
 * The tool a lit cell shows, as an index into `count` tools; -1 (a dot) at the faintest
 * level, as with the marks. Each cell keeps its tool for a few seconds before some swap.
 */
export function toolFor(level: number, col: number, row: number, time: number, count: number): number {
  if (level <= 0 || count <= 0) return -1
  return Math.floor(hash3(col, row, Math.floor(time * TOOL_SWAP) + 7919) * count)
}

/** An icon as `@hugeicons/core-free-icons` gives it: SVG elements in a 24-unit box. */
export type IconElements = readonly (readonly [string, { readonly [attr: string]: string | number | undefined }])[]

/**
 * An icon's paths and their stroke widths, for drawing it on a canvas with Path2D. Its
 * other elements (circles, rects) are skipped; the tool icons are paths only.
 */
export function iconStrokes(icon: IconElements): { d: string; width: number }[] {
  return icon.flatMap(([tag, attrs]) =>
    tag === 'path' && typeof attrs.d === 'string' ? [{ d: attrs.d, width: Number(attrs.strokeWidth ?? 1.5) }] : [],
  )
}

/** The share of cells lit at any moment (any level, dots included). */
export const COVERAGE = 0.26

/**
 * How far to shift this frame's field so that `coverage` of its cells reach the faintest
 * level. On its own the field swells and ebbs as a whole: from nearly empty (1% lit) to
 * half the grid within seconds, and nearly empty at the very start. Shifted each frame, the
 * clusters still grow, fade and drift, but there is always about as much to see.
 */
export function steadyOffset(values: ArrayLike<number>, coverage: number = COVERAGE): number {
  if (values.length === 0) return 0
  const sorted = Float64Array.from(values).sort()
  const index = Math.min(sorted.length - 1, Math.max(0, Math.floor((1 - coverage) * sorted.length)))
  return GLYPH_LEVELS[0].min - sorted[index]
}
