import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { PageLoader } from '../PageLoader'

describe('PageLoader', () => {
  it('is a loading status for assistive tech, named Loading by default', () => {
    render(<PageLoader />)
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument()
    render(<PageLoader label="Loading your listings" />)
    expect(screen.getByRole('status', { name: 'Loading your listings' })).toBeInTheDocument()
  })

  it('spins the logo mark, and holds it still for reduced motion, pulsing instead', () => {
    const { container } = render(<PageLoader />)
    const mark = container.querySelector('svg')!
    expect(mark.querySelector('[data-part="badge"]')).toBeInTheDocument()
    expect(mark).toHaveAttribute('aria-hidden', 'true')
    expect(mark).toHaveClass('animate-spin', 'motion-reduce:animate-pulse')
  })
})
