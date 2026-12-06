import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { withNuqsTestingAdapter } from 'nuqs/adapters/testing'

const signedIn = vi.hoisted(() => ({ value: false }))

vi.mock('@clerk/nextjs', () => ({
  Show: ({ when, children }: { when: 'signed-in' | 'signed-out'; children: React.ReactNode }) =>
    (when === 'signed-in') === signedIn.value ? <>{children}</> : null,
}))

// A canvas, which jsdom can't draw; GlyphField has its own tests.
vi.mock('@/components/common/GlyphField', () => ({
  default: ({ color }: { color?: string }) => <div data-testid="glyph-field" data-color={color} />,
}))

// The combobox reads Convex and the router; it has its own tests. Here, what the hero asks of it.
vi.mock('@/features/lending/components/ToolSearchCombobox', () => ({
  ToolSearchCombobox: ({ size, placeholder }: { size?: string; placeholder?: string }) => (
    <form role="search" data-size={size}>
      <input role="combobox" aria-label="Search tools" placeholder={placeholder} />
    </form>
  ),
}))

import Hero from '../hero'
import QuickLinks from '../quick-links'

const renderHero = () => render(<Hero />, { wrapper: withNuqsTestingAdapter() })

beforeEach(() => {
  signedIn.value = false
})

describe('Hero', () => {
  it('shows the tagline with no description under it', () => {
    renderHero()
    expect(
      screen.getByRole('heading', { level: 1, name: "Borrow what you need. Lend what you don't." }),
    ).toBeInTheDocument()
    expect(screen.queryByText(/neighborhood tool-lending board/i)).not.toBeInTheDocument()
  })

  it("searches with the dashboard's combobox, as the big box, suggesting tools as you type", () => {
    renderHero()
    expect(screen.getByRole('search')).toHaveAttribute('data-size', 'lg')
    // The home header shows its own search once this one scrolls away (HeaderSearch).
    expect(screen.getByRole('search').closest('[data-slot="hero-search"]')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: /search tools/i })).toHaveAttribute(
      'placeholder',
      'What do you need to borrow?',
    )
  })

  it('has no sign-in button under the search when signed out (the header has one)', () => {
    renderHero()
    expect(screen.queryByRole('button', { name: /sign in/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /go to the board/i })).not.toBeInTheDocument()
  })

  it('has a decorative, changing glyph pattern behind it that screen readers skip', () => {
    const { container } = renderHero()
    const background = container.querySelector('[data-slot="hero-background"]')
    expect(background).toHaveAttribute('aria-hidden', 'true')
    expect(background?.querySelector('[data-testid="glyph-field"]')).toHaveAttribute('data-color', '#ff6700')
    // Toned down, so the tools stay in the background: the brightest are under half strength.
    expect(background).toHaveClass('opacity-50')
  })

  it('leaves "Go to the board" to the header, signed in or not', () => {
    signedIn.value = true
    renderHero()
    expect(screen.queryByRole('link', { name: /go to the board/i })).not.toBeInTheDocument()
  })
})

describe('QuickLinks', () => {
  it('links to listing a tool, my requests and my saved items', () => {
    render(<QuickLinks />)
    expect(screen.getByRole('link', { name: /saved items/i })).toHaveAttribute('href', '/bookmarks')
    expect(screen.getByRole('link', { name: /lend a tool/i })).toHaveAttribute('href', '/listings/new')
    expect(screen.getByRole('link', { name: /my requests/i })).toHaveAttribute('href', '/requests')
  })

  it('opens "How it works" in a dialog rather than linking to a section', async () => {
    render(<QuickLinks />)
    expect(screen.queryByRole('link', { name: /how it works/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /how it works/i }))

    expect(screen.getByRole('dialog', { name: /how it works/i })).toBeInTheDocument()
  })
})

describe('HowItWorks dialog', () => {
  it('explains the three steps', async () => {
    render(<QuickLinks />)
    await userEvent.click(screen.getByRole('button', { name: /how it works/i }))

    const steps = screen.getAllByRole('listitem')
    expect(steps).toHaveLength(3)
    expect(steps[0]).toHaveTextContent(/list/i)
    expect(steps[1]).toHaveTextContent(/request/i)
    expect(steps[2]).toHaveTextContent(/return/i)
  })

  it('closes from its close button', async () => {
    render(<QuickLinks />)
    await userEvent.click(screen.getByRole('button', { name: /how it works/i }))
    await userEvent.click(screen.getByRole('button', { name: /close/i }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
