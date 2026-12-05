import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { withNuqsTestingAdapter } from 'nuqs/adapters/testing'

const signedIn = vi.hoisted(() => ({ value: false }))

vi.mock('@clerk/nextjs', () => ({
  Show: ({ when, children }: { when: 'signed-in' | 'signed-out'; children: React.ReactNode }) =>
    (when === 'signed-in') === signedIn.value ? <>{children}</> : null,
}))

import Hero from '../hero'
import About from '../about'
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

  it('has a search box for tools', () => {
    renderHero()
    expect(screen.getByRole('search')).toBeInTheDocument()
    expect(screen.getByRole('searchbox', { name: /search tools/i })).toBeInTheDocument()
  })

  it('has no sign-in button under the search when signed out (the header has one)', () => {
    renderHero()
    expect(screen.queryByRole('button', { name: /sign in/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /go to the board/i })).not.toBeInTheDocument()
  })

  it('links to the board when signed in', () => {
    signedIn.value = true
    renderHero()
    expect(screen.getByRole('link', { name: /go to the board/i })).toHaveAttribute('href', '/tools')
  })
})

describe('QuickLinks', () => {
  it('links to how it works and to listing a tool', () => {
    render(<QuickLinks />)
    expect(screen.getByRole('link', { name: /how it works/i })).toHaveAttribute('href', '#how-it-works')
    expect(screen.getByRole('link', { name: /lend a tool/i })).toHaveAttribute('href', '/listings/new')
    expect(screen.getByRole('link', { name: /my requests/i })).toHaveAttribute('href', '/requests')
  })
})

describe('About', () => {
  it('is the how-it-works anchor', () => {
    const { container } = render(<About />)
    expect(container.querySelector('#how-it-works')).toBeInTheDocument()
  })

  it('explains the three steps', () => {
    render(<About />)
    expect(screen.getByRole('heading', { name: /how it works/i })).toBeInTheDocument()
    const steps = screen.getAllByRole('listitem')
    expect(steps).toHaveLength(3)
    expect(steps[0]).toHaveTextContent(/list/i)
    expect(steps[1]).toHaveTextContent(/request/i)
    expect(steps[2]).toHaveTextContent(/return/i)
  })
})
