import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Logo, LogoMark } from '../Logo'

describe('Logo', () => {
  it('links home, named by the wordmark', () => {
    render(<Logo />)
    expect(screen.getByRole('link', { name: 'LendLoop' })).toHaveAttribute('href', '/')
  })

  it('shows the mark next to the wordmark, hidden from assistive tech', () => {
    const { container } = render(<Logo />)
    const svg = container.querySelector('svg')
    expect(svg).toBeInTheDocument()
    expect(svg).toHaveAttribute('aria-hidden', 'true')
  })

  it('draws the loop on a diagonal, rising to the right, in a square box', () => {
    const { container } = render(<LogoMark />)
    const [, , width, height] = container.querySelector('svg')!.getAttribute('viewBox')!.split(' ').map(Number)
    expect(width).toBe(height)
    const turn = container.querySelector('[data-part="turn"]')
    expect(turn).toHaveAttribute('transform', expect.stringMatching(/^rotate\(-45 /))
    expect(turn).toContainElement(container.querySelector('[data-part="mark"]') as HTMLElement)
    expect(turn).toContainElement(container.querySelector('[data-part="cut"]') as HTMLElement)
  })

  it('sits the loop in a circle, centered, its tips about 74% of the way to the edge', () => {
    const { container } = render(<LogoMark />)
    const svg = container.querySelector('svg')!
    const [x, y, width] = svg.getAttribute('viewBox')!.split(' ').map(Number)
    const circle = container.querySelector('circle[data-part="badge"]')!
    const r = Number(circle.getAttribute('r'))
    // The circle fills the box exactly, and is centered on the loop's own center (204, 101.5),
    // which TURN rotates about.
    expect(2 * r).toBe(width)
    expect(Number(circle.getAttribute('cx'))).toBe(x + r)
    expect(Number(circle.getAttribute('cy'))).toBe(y + r)
    expect([Number(circle.getAttribute('cx')), Number(circle.getAttribute('cy'))]).toEqual([204, 101.5])
    // The loop reaches 203.3 units from its center: about 74% of the radius.
    expect(203.3 / r).toBeCloseTo(0.74, 2)
    // Drawn first, so the loop sits on top of it.
    expect(svg.firstElementChild).toBe(circle)
  })

  it('lets the circle draw past its box, so whole-pixel snapping of a fractional size cannot shave its edge', () => {
    const { container } = render(<LogoMark />)
    expect(container.querySelector('svg')).toHaveClass('overflow-visible')
  })

  it('is a dark circle with a white loop by default, and the reverse on dark surfaces', () => {
    const { container, rerender } = render(<LogoMark />)
    const part = (name: string) => container.querySelector(`[data-part="${name}"]`)
    expect(part('badge')).toHaveClass('fill-primary')
    expect(part('mark')).toHaveClass('fill-primary-foreground')
    // The cut separating the fingers is drawn in the circle's color.
    expect(part('cut')).toHaveClass('stroke-primary')

    rerender(<LogoMark tone="inverted" />)
    expect(part('badge')).toHaveClass('fill-primary-foreground')
    expect(part('mark')).toHaveClass('fill-primary')
    expect(part('cut')).toHaveClass('stroke-primary-foreground')
  })

  it('draws the circle a little bigger than the old bare mark next to the wordmark (h-7)', () => {
    const { container } = render(<Logo />)
    expect(container.querySelector('svg')).toHaveClass('h-7')
  })
})
