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

  it('uses the navy mark by default and the light mark on dark surfaces', () => {
    const { container, rerender } = render(<LogoMark />)
    expect(container.querySelector('[data-part="mark"]')).toHaveClass('fill-[#131927]')

    rerender(<LogoMark tone="inverted" />)
    expect(container.querySelector('[data-part="mark"]')).toHaveClass('fill-primary-foreground')
    expect(container.querySelector('[data-part="cut"]')).toHaveClass('stroke-primary')
  })
})
