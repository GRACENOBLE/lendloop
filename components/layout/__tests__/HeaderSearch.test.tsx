import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

const state = vi.hoisted(() => ({ past: false, args: [] as unknown[] }))
vi.mock('@/lib/useScrolledPast', () => ({
  useScrolledPast: (...args: unknown[]) => {
    state.args = args
    return state.past
  },
}))
// The combobox reads Convex, the router and the URL; it has its own tests.
vi.mock('@/features/lending/components/ToolSearchCombobox', () => ({
  ToolSearchCombobox: ({ size, surface }: { size?: string; surface?: string }) => (
    <input role="combobox" aria-label="Search tools" data-size={size ?? 'default'} data-surface={surface} />
  ),
}))

import { HeaderSearch } from '../HeaderSearch'

beforeEach(() => {
  state.past = false
})

const slot = () => screen.getByTestId('header-search')

describe('HeaderSearch', () => {
  it("watches the hero's search, behind the 4rem header", () => {
    render(<HeaderSearch />)
    expect(state.args).toEqual(['[data-slot="hero-search"]', 4])
  })

  it('stays hidden and out of reach while the hero search shows', () => {
    render(<HeaderSearch />)
    expect(slot()).toHaveAttribute('inert')
    expect(slot()).toHaveClass('pointer-events-none', 'opacity-0')
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  })

  it("fades in the dashboard's search once the hero search has scrolled away", () => {
    state.past = true
    render(<HeaderSearch />)
    expect(slot()).not.toHaveAttribute('inert')
    expect(slot()).toHaveClass('opacity-100')
    expect(screen.getByRole('combobox', { name: 'Search tools' })).toHaveAttribute('data-size', 'default')
    // White: the header is muted once the page scrolls.
    expect(screen.getByRole('combobox', { name: 'Search tools' })).toHaveAttribute('data-surface', 'white')
  })

  it('shows from md up only: on phones the header has no room for it', () => {
    state.past = true
    render(<HeaderSearch />)
    expect(slot()).toHaveClass('max-md:hidden')
  })
})
