import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'

// A canvas, which jsdom can't draw; GlyphField has its own tests.
vi.mock('@/components/common/GlyphField', () => ({
  default: ({ color, tools, cellRem }: { color?: string; tools?: unknown[]; cellRem?: number }) => (
    <div data-testid="glyph-field" data-color={color} data-tools={tools?.length ?? 0} data-cell={cellRem} />
  ),
}))

import { TOOL_CELL_REM, TOOL_GLYPHS } from '@/components/common/toolGlyphs'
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
    const field = background?.querySelector('[data-testid="glyph-field"]')
    expect(field).toHaveAttribute('data-color', '#ff6700')
    // The hero's tools, at its size and half strength, rather than crosses.
    expect(field).toHaveAttribute('data-tools', String(TOOL_GLYPHS.length))
    expect(field).toHaveAttribute('data-cell', String(TOOL_CELL_REM))
    expect(background).toHaveClass('opacity-50')
  })

  it('links the logo home on the panel and, for small screens, above the form', () => {
    render(<AuthShell>form</AuthShell>)
    const logos = screen.getAllByRole('link', { name: /lendloop/i })
    expect(logos).toHaveLength(2)
    for (const logo of logos) expect(logo).toHaveAttribute('href', '/')
  })

  it('tells people, under the form, that continuing means agreeing to the terms and privacy policy', () => {
    render(<AuthShell>form</AuthShell>)
    const notice = screen.getByText(/by continuing, you agree to our/i)
    expect(within(notice).getByRole('link', { name: 'Terms of use' })).toHaveAttribute('href', '/terms')
    expect(within(notice).getByRole('link', { name: 'Privacy policy' })).toHaveAttribute('href', '/privacy')
  })
})
