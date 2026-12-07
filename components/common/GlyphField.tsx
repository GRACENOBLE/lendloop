'use client'

import { useEffect, useRef } from 'react'
import {
  CURSOR_STRENGTH,
  GLYPHS,
  GLYPH_LEVELS,
  cursorLift,
  fieldAt,
  glyphFor,
  glyphLevel,
  iconStrokes,
  steadyOffset,
  toolFor,
} from '@/lib/glyphField'
import type { IconData } from '@/components/common/Icon'
import { cn } from '@/lib/utils'

interface GlyphFieldProps {
  /** The glyphs' color, any CSS color. Each level draws it at its own opacity. */
  color?: string
  /**
   * Tool icons to show in place of + and × (lit cells take one each, the faintest stay
   * dots). Pass a stable array, such as a module constant: a new one redraws the sprites.
   */
  tools?: readonly IconData[]
  /** A cell's size in rem. Icons need more room than the marks' default. */
  cellRem?: number
  className?: string
}

/** A cell's size, in rem, so the grid follows the app's wide-screen scale (styling.md). */
const CELL_REM = 0.75
/** An icon fills this much of its cell, leaving a gap between neighbours. */
const ICON_FILL = 0.78
/** Icons' strokes, thickened a little from their 1.5 so they read at this small size. */
const ICON_STROKE_SCALE = 1.2
/**
 * The cursor's patch, from its center to where it fades out, in rem: the same reach
 * whatever the cell size (in cells, the hero's bigger tool cells made it twice as wide).
 */
const CURSOR_RADIUS_REM = 6
/** How quickly the patch catches up with the pointer, and fades in and out, per frame. */
const FOLLOW = 0.2
const FADE = 0.08

/**
 * A grid of small glyphs (·, + and ×, or tool icons when `tools` is given) in clusters
 * that grow, fade and drift (lib/glyphField.ts), with a patch that follows the mouse. Drawn on a canvas that
 * fills its positioned parent, as a background: hidden from screen readers, and it
 * doesn't take pointer events, so the page reads the pointer from the window instead.
 *
 * It pauses while off screen (and in hidden tabs, with requestAnimationFrame). For
 * visitors who prefer reduced motion it holds one still frame and moves the patch
 * only when the pointer moves. Without a 2D context it stays an empty canvas.
 */
export default function GlyphField({ color = '#ff6700', tools, cellRem = CELL_REM, className }: GlyphFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return

    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    const start = performance.now()
    let width = 0
    let height = 0
    let cell = 12
    let rootFont = 16
    // Keyed by glyph ('·', '+', '×') or by `tool:<index>`.
    let sprites = new Map<string, HTMLCanvasElement>()
    // Where the patch is (eased toward the pointer), and how strongly it shows.
    const patch = { x: 0, y: 0, targetX: 0, targetY: 0, strength: 0, target: 0 }
    let frame = 0
    let onScreen = true
    // This frame's field, before the cursor: reused, to keep the lit share steady.
    let values = new Float32Array(0)

    /**
     * Each glyph drawn once at full opacity; frames stamp these copies, which is cheap.
     * They are drawn as shapes, not text: a font's × is small and thin at this size, and
     * its weight would vary between systems.
     */
    const makeSprites = (dpr: number) => {
      const size = Math.ceil(cell * dpr)
      const mid = size / 2
      const arm = size * 0.24
      sprites = new Map()
      const sprite = (key: string, paint: (draw: CanvasRenderingContext2D) => void) => {
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const draw = canvas.getContext('2d')
        if (draw) {
          draw.fillStyle = color
          draw.strokeStyle = color
          draw.lineCap = 'round'
          draw.lineJoin = 'round'
          paint(draw)
        }
        sprites.set(key, canvas)
      }
      // The dot, for the faintest level in both modes.
      sprite('·', (draw) => {
        const dot = Math.max(1, size * 0.14)
        draw.fillRect(mid - dot / 2, mid - dot / 2, dot, dot)
      })
      if (tools?.length) {
        // Each icon scaled from its 24-unit box into the middle of the cell.
        const scale = (size * ICON_FILL) / 24
        tools.forEach((icon, index) =>
          sprite(`tool:${index}`, (draw) => {
            draw.translate((size - 24 * scale) / 2, (size - 24 * scale) / 2)
            draw.scale(scale, scale)
            for (const { d, width } of iconStrokes(icon)) {
              draw.lineWidth = width * ICON_STROKE_SCALE
              draw.stroke(new Path2D(d))
            }
          }),
        )
        return
      }
      for (const glyph of GLYPHS.filter((g) => g !== '·')) {
        sprite(glyph, (draw) => {
          draw.lineWidth = Math.max(1, size * 0.13)
          draw.beginPath()
          if (glyph === '+') {
            draw.moveTo(mid - arm, mid)
            draw.lineTo(mid + arm, mid)
            draw.moveTo(mid, mid - arm)
            draw.lineTo(mid, mid + arm)
          } else {
            draw.moveTo(mid - arm, mid - arm)
            draw.lineTo(mid + arm, mid + arm)
            draw.moveTo(mid + arm, mid - arm)
            draw.lineTo(mid - arm, mid + arm)
          }
          draw.stroke()
        })
      }
    }

    const draw = (now: number) => {
      const time = still ? 0 : (now - start) / 1000
      const radius = CURSOR_RADIUS_REM * rootFont
      const cols = Math.ceil(width / cell)
      const rows = Math.ceil(height / cell)
      context.clearRect(0, 0, width, height)
      if (values.length !== cols * rows) values = new Float32Array(cols * rows)
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) values[row * cols + col] = fieldAt(col, row, time)
      }
      // About the same share lit in every frame, the first included (lib/glyphField.ts).
      const offset = steadyOffset(values)
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          let value = values[row * cols + col] + offset
          if (patch.strength > 0.01) {
            const dx = (col + 0.5) * cell - patch.x
            const dy = (row + 0.5) * cell - patch.y
            value += CURSOR_STRENGTH * patch.strength * cursorLift(dx, dy, radius)
          }
          const level = glyphLevel(value)
          if (level < 0) continue
          const tool = tools?.length ? toolFor(level, col, row, time, tools.length) : null
          const key = tool === null ? glyphFor(level, col, row, time) : tool < 0 ? '·' : `tool:${tool}`
          const sprite = sprites.get(key)
          if (!sprite) continue
          context.globalAlpha = GLYPH_LEVELS[level].alpha
          context.drawImage(sprite, col * cell, row * cell, cell, cell)
        }
      }
      context.globalAlpha = 1
    }

    const tick = (now: number) => {
      patch.x += (patch.targetX - patch.x) * FOLLOW
      patch.y += (patch.targetY - patch.y) * FOLLOW
      patch.strength += (patch.target - patch.strength) * FADE
      draw(now)
      frame = requestAnimationFrame(tick)
    }

    const play = () => {
      cancelAnimationFrame(frame)
      if (!still && onScreen) frame = requestAnimationFrame(tick)
    }

    const measure = () => {
      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      rootFont = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
      width = rect.width
      height = rect.height
      cell = cellRem * rootFont
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      context.setTransform(dpr, 0, 0, dpr, 0, 0)
      makeSprites(dpr)
      draw(performance.now())
    }

    const onPointerMove = (event: PointerEvent) => {
      // Touch drags scroll the page; only a mouse or pen hovers.
      if (event.pointerType === 'touch') return
      const rect = canvas.getBoundingClientRect()
      const x = event.clientX - rect.left
      const y = event.clientY - rect.top
      const inside = x >= 0 && y >= 0 && x <= rect.width && y <= rect.height
      patch.targetX = x
      patch.targetY = y
      // Appear where the pointer enters, rather than sliding in from the last spot.
      if (inside && patch.strength < 0.01) {
        patch.x = x
        patch.y = y
      }
      patch.target = inside ? 1 : 0
      if (still) {
        Object.assign(patch, { x, y, strength: patch.target })
        draw(performance.now())
      }
    }
    const onPointerLeave = () => {
      patch.target = 0
      if (still) {
        patch.strength = 0
        draw(performance.now())
      }
    }

    measure()
    play()
    const resize = new ResizeObserver(measure)
    resize.observe(canvas)
    const visibility = new IntersectionObserver(([entry]) => {
      onScreen = entry?.isIntersecting ?? true
      play()
    })
    visibility.observe(canvas)
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    document.documentElement.addEventListener('pointerleave', onPointerLeave)

    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      visibility.disconnect()
      window.removeEventListener('pointermove', onPointerMove)
      document.documentElement.removeEventListener('pointerleave', onPointerLeave)
    }
  }, [color, tools, cellRem])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={cn('pointer-events-none absolute inset-0 size-full', className)}
    />
  )
}
