import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { render } from '@testing-library/react'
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
  }
}

let contexts: ReturnType<typeof fakeContext>[]
let getContext: MockInstance<HTMLCanvasElement['getContext']>
let reducedMotion: boolean

beforeEach(() => {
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

  it('stays an empty canvas without a 2D context, and unmounts cleanly', () => {
    getContext.mockReturnValue(null)
    const { container, unmount } = render(<GlyphField />)
    expect(container.querySelector('canvas')).toBeInTheDocument()
    expect(() => unmount()).not.toThrow()
  })
})
