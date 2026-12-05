import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { AvailabilityBadge, TrustedLenderBadge } from '../Badges'

describe('AvailabilityBadge', () => {
  it('labels the availability', () => {
    render(<AvailabilityBadge availability="on_loan" />)
    expect(screen.getByText('On loan')).toBeInTheDocument()
  })

  it("keeps the dot round (it doesn't shrink) and sets the text tight so it centers", () => {
    const { container } = render(<AvailabilityBadge availability="available" />)
    const badge = container.firstElementChild
    expect(badge).toHaveClass('leading-none', 'text-[0.6875rem]')
    // A whole number of pixels, so Chrome snaps its width and height alike: a fractional
    // size (0.375rem on a scaled-up wide screen is ~7.4px) can paint 8×7, an oval.
    expect(badge?.querySelector('[aria-hidden]')).toHaveClass('size-[round(0.375rem,1px)]', 'shrink-0', 'rounded-full')
  })

  it('shows a green dot when available, and a grey one on loan', () => {
    const { container, rerender } = render(<AvailabilityBadge availability="available" />)
    expect(container.querySelector('[aria-hidden]')).toHaveClass('bg-success')
    rerender(<AvailabilityBadge availability="on_loan" />)
    expect(container.querySelector('[aria-hidden]')).toHaveClass('bg-muted-foreground/50')
  })
})

describe('TrustedLenderBadge', () => {
  it('says Trusted Lender, with a green check hidden from screen readers', () => {
    const { container } = render(<TrustedLenderBadge />)
    expect(container).toHaveTextContent('Trusted Lender')
    expect(container.querySelector('svg')).toHaveClass('text-success')
  })
})
