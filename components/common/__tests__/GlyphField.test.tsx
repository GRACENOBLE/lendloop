import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { render } from '@testing-library/react'
import { DrillIcon, HammerIcon } from '@hugeicons/core-free-icons'
// A flat field (0.3 everywhere, unshifted) unless a test says otherwise: only the cursor's
// lift can light a cell then, so what is drawn shows the patch's reach.
const field = vi.hoisted(() => ({ flat: false }))
vi.mock('@/lib/glyphField', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/glyphField')>()
  return {
    ...real,
    fieldAt: (...args: Parameters<typeof real.fieldAt>) => (field.flat ? 0.3 : real.fieldAt(...args)),
    steadyOffset: (...args: Parameters<typeof real.steadyOffset>) => (field.flat ? 0 : real.steadyOffset(...args)),
  }
})

import GlyphField from '../GlyphField'

/** A stand-in 2D context that records what is drawn; jsdom can't draw on a canvas. */
function fakeContext() {
  return {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: '',
    globalAlpha: 1,
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    drawImage: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    fillRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
  }
}

/** jsdom has no Path2D: this one keeps the path data it was given. */
class FakePath2D {
  constructor(public d?: string) {}
}

let contexts: ReturnType<typeof fakeContext>[]
let getContext: MockInstance<HTMLCanvasElement['getContext']>
let reducedMotion: boolean

beforeEach(() => {
  field.flat = false
  vi.stubGlobal('Path2D', FakePath2D)
  contexts = []
  reducedMotion = false
  getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
    const context = fakeContext()
    contexts.push(context)
    return context as unknown as CanvasRenderingContext2D
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue(
    DOMRect.fromRect({ x: 0, y: 0, width: 600, height: 300 }),
  )
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduce') && reducedMotion,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('GlyphField', () => {
  it('is a canvas hidden from screen readers that fills its parent', () => {
    const { container } = render(<GlyphField className="opacity-80" />)
    const canvas = container.querySelector('canvas')
    expect(canvas).toHaveAttribute('aria-hidden', 'true')
    expect(canvas).toHaveClass('absolute', 'inset-0', 'size-full', 'opacity-80')
  })

  it('draws its glyphs (a dot, then + and × as two strokes each) in the given color, the first frame right away', () => {
    render(<GlyphField color="#22c55e" />)
    const [main, dot, plus, cross] = contexts
    expect(dot.fillRect).toHaveBeenCalledOnce()
    expect(plus.lineTo).toHaveBeenCalledTimes(2)
    expect(cross.lineTo).toHaveBeenCalledTimes(2)
    for (const sprite of [dot, plus, cross]) {
      expect(sprite.fillStyle).toBe('#22c55e')
      expect(sprite.strokeStyle).toBe('#22c55e')
    }
    expect(main.drawImage).toHaveBeenCalled()
  })

  it('draws tools in place of + and × when given them, a sprite each, from their paths', () => {
    render(<GlyphField color="#ff6700" tools={[DrillIcon, HammerIcon]} />)
    const [main, dot, drill, hammer] = contexts
    expect(dot.fillRect).toHaveBeenCalledOnce()
    expect(contexts).toHaveLength(4)
    for (const [sprite, icon] of [
      [drill, DrillIcon],
      [hammer, HammerIcon],
    ] as const) {
      expect(sprite.strokeStyle).toBe('#ff6700')
      expect(sprite.stroke).toHaveBeenCalledTimes(icon.length)
      const paths = sprite.stroke.mock.calls.map(([path]) => (path as FakePath2D).d)
      expect(paths).toEqual(icon.map(([, attrs]) => (attrs as { d: string }).d))
      // Scaled from the icon's 24-unit box into the cell.
      expect(sprite.scale).toHaveBeenCalled()
    }
    expect(main.drawImage).toHaveBeenCalled()
  })

  it('takes a cell size, in rem, for glyphs that need more room than a mark', () => {
    render(<GlyphField tools={[HammerIcon]} cellRem={1.25} />)
    const [main] = contexts
    // jsdom's root font size falls back to 16px: 1.25rem is 20px.
    const sizes = new Set(main.drawImage.mock.calls.map((call) => call[3]))
    expect([...sizes]).toEqual([20])
  })

  it('animates, unless the visitor asks for reduced motion', () => {
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(1)
    const { unmount } = render(<GlyphField />)
    expect(raf).toHaveBeenCalled()
    unmount()

    raf.mockClear()
    reducedMotion = true
    render(<GlyphField />)
    expect(raf).not.toHaveBeenCalled()
    expect(contexts.at(-4)?.drawImage).toHaveBeenCalled()
  })

  it.each([
    ['marks', 0.75],
    ['tools', 1.25],
  ])('lights a patch around the pointer 6rem across its radius, whatever the cell size (%s)', (_, cellRem) => {
    field.flat = true
    reducedMotion = true
    render(<GlyphField tools={cellRem > 1 ? [HammerIcon] : undefined} cellRem={cellRem} />)
    const [main] = contexts
    main.drawImage.mockClear()
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: 300, clientY: 150, pointerType: 'mouse' }))
    const distances = main.drawImage.mock.calls.map(([, x, y, w, h]) =>
      Math.hypot((x as number) + (w as number) / 2 - 300, (y as number) + (h as number) / 2 - 150),
    )
    expect(distances.length).toBeGreaterThan(0)
    // jsdom's root font is 16px: 6rem is 96px. On a flat 0.3 field a cell lights where the
    // lift adds 0.3 (0.6 of CURSOR_STRENGTH), which cursorLift reaches within 0.433 of the
    // radius: ~42px, where a 10-cell radius would reach 52px (marks) or 87px (tools).
    expect(Math.max(...distances)).toBeLessThanOrEqual(0.44 * 96)
    expect(Math.max(...distances)).toBeGreaterThan(25)
  })

  it('stays an empty canvas without a 2D context, and unmounts cleanly', () => {
    getContext.mockReturnValue(null)
    const { container, unmount } = render(<GlyphField />)
    expect(container.querySelector('canvas')).toBeInTheDocument()
    expect(() => unmount()).not.toThrow()
  })
})
