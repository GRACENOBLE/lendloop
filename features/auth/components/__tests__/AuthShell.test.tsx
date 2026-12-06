import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

// A canvas, which jsdom can't draw; GlyphField has its own tests.
vi.mock('@/components/common/GlyphField', () => ({
  default: ({ color }: { color?: string }) => <div data-testid="glyph-field" data-color={color} />,
}))

import { AuthShell } from '../AuthShell'

describe('AuthShell', () => {
  it('renders the page beside a brand panel with the tagline (not a heading)', () => {
    render(
      <AuthShell>
        <h1>Sign in</h1>
      </AuthShell>,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument()
    expect(screen.getByText("Borrow what you need. Lend what you don't.")).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /borrow what you need/i })).not.toBeInTheDocument()
    expect(screen.getByText(/neighbo/i)).toBeInTheDocument()
  })

  it('draws the blaze orange glyph field behind the panel, hidden from screen readers', () => {
    const { container } = render(<AuthShell>form</AuthShell>)
    const background = container.querySelector('[data-slot="auth-background"]')
    expect(background).toHaveAttribute('aria-hidden', 'true')
    expect(background?.querySelector('[data-testid="glyph-field"]')).toHaveAttribute('data-color', '#ff6700')
  })

  it('links the logo home on the panel and, for small screens, above the form', () => {
    render(<AuthShell>form</AuthShell>)
    const logos = screen.getAllByRole('link', { name: /lendloop/i })
    expect(logos).toHaveLength(2)
    for (const logo of logos) expect(logo).toHaveAttribute('href', '/')
  })
})
