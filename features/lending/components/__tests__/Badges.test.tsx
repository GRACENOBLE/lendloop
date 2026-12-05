import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { AvailabilityBadge } from '../Badges'

describe('AvailabilityBadge', () => {
  it('labels the availability', () => {
    render(<AvailabilityBadge availability="on_loan" />)
    expect(screen.getByText('On loan')).toBeInTheDocument()
  })

  it("keeps the dot round (it doesn't shrink) and sets the text tight so it centers", () => {
    const { container } = render(<AvailabilityBadge availability="available" />)
    const badge = container.firstElementChild
    expect(badge).toHaveClass('leading-none', 'text-[0.6875rem]')
    expect(badge?.querySelector('[aria-hidden]')).toHaveClass('size-1.5', 'shrink-0', 'rounded-full')
  })

  it('shows a green dot when available, and a grey one on loan', () => {
    const { container, rerender } = render(<AvailabilityBadge availability="available" />)
    expect(container.querySelector('[aria-hidden]')).toHaveClass('bg-success')
    rerender(<AvailabilityBadge availability="on_loan" />)
    expect(container.querySelector('[aria-hidden]')).toHaveClass('bg-muted-foreground/50')
  })
})
