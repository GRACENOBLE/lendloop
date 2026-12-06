import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Search01Icon } from '@hugeicons/core-free-icons'
import { Icon } from '../Icon'

describe('Icon', () => {
  it('renders a Hugeicons svg, decorative by default', () => {
    const { container } = render(<Icon icon={Search01Icon} className="size-4 text-muted-foreground" />)
    const svg = container.querySelector('svg')
    expect(svg).toBeInTheDocument()
    expect(svg).toHaveAttribute('aria-hidden', 'true')
    expect(svg).toHaveClass('size-4', 'text-muted-foreground')
    expect(svg?.querySelector('path')).toBeInTheDocument()
  })

  it('can be made meaningful with a label', () => {
    render(<Icon icon={Search01Icon} aria-hidden={false} role="img" aria-label="Search" />)
    expect(screen.getByRole('img', { name: 'Search' })).toBeInTheDocument()
  })
})
