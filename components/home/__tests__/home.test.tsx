import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { withNuqsTestingAdapter } from 'nuqs/adapters/testing'

const signedIn = vi.hoisted(() => ({ value: false }))
const signInButtonProps = vi.hoisted(() => ({ value: {} as Record<string, unknown> }))

vi.mock('@clerk/nextjs', () => ({
  Show: ({ when, children }: { when: 'signed-in' | 'signed-out'; children: React.ReactNode }) =>
    (when === 'signed-in') === signedIn.value ? <>{children}</> : null,
  SignInButton: ({ children, ...props }: { children: React.ReactNode }) => {
    signInButtonProps.value = props
    return <div data-testid="sign-in-button">{children}</div>
  },
}))

import Hero from '../hero'
import About from '../about'
import QuickLinks from '../quick-links'

const renderHero = () => render(<Hero />, { wrapper: withNuqsTestingAdapter() })

beforeEach(() => {
  signedIn.value = false
  signInButtonProps.value = {}
})

describe('Hero', () => {
  it('shows the tagline and what LendLoop is', () => {
    renderHero()
    expect(
      screen.getByRole('heading', { level: 1, name: "Borrow what you need. Lend what you don't." }),
    ).toBeInTheDocument()
    expect(screen.getByText(/neighborhood tool-lending board/i)).toBeInTheDocument()
  })

  it('has a search box for tools', () => {
    renderHero()
    expect(screen.getByRole('search')).toBeInTheDocument()
    expect(screen.getByRole('searchbox', { name: /search tools/i })).toBeInTheDocument()
  })

  it('offers Clerk sign-in when signed out, landing on the board', () => {
    renderHero()
    const button = screen.getByRole('button', { name: /sign in to lend or borrow/i })
    expect(screen.getByTestId('sign-in-button')).toContainElement(button)
    expect(signInButtonProps.value).toMatchObject({ forceRedirectUrl: '/tools', signUpForceRedirectUrl: '/tools' })
    expect(screen.queryByRole('link', { name: /go to the board/i })).not.toBeInTheDocument()
  })

  it('links to the board when signed in', () => {
    signedIn.value = true
    renderHero()
    expect(screen.getByRole('link', { name: /go to the board/i })).toHaveAttribute('href', '/tools')
    expect(screen.queryByTestId('sign-in-button')).not.toBeInTheDocument()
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
