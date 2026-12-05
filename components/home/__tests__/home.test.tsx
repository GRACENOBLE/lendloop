import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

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

beforeEach(() => {
  signedIn.value = false
  signInButtonProps.value = {}
})

describe('Hero', () => {
  it('shows the tagline and what LendLoop is', () => {
    render(<Hero />)
    expect(
      screen.getByRole('heading', { level: 1, name: "Borrow what you need. Lend what you don't." }),
    ).toBeInTheDocument()
    expect(screen.getByText(/neighborhood tool-lending board/i)).toBeInTheDocument()
  })

  it('offers Clerk sign-in when signed out, landing on the board', () => {
    render(<Hero />)
    const button = screen.getByRole('button', { name: /sign in to lend or borrow/i })
    expect(screen.getByTestId('sign-in-button')).toContainElement(button)
    expect(signInButtonProps.value).toMatchObject({ forceRedirectUrl: '/tools', signUpForceRedirectUrl: '/tools' })
    expect(screen.queryByRole('link', { name: /go to the board/i })).not.toBeInTheDocument()
  })

  it('links to the board when signed in', () => {
    signedIn.value = true
    render(<Hero />)
    expect(screen.getByRole('link', { name: /go to the board/i })).toHaveAttribute('href', '/tools')
    expect(screen.queryByTestId('sign-in-button')).not.toBeInTheDocument()
  })
})

describe('About', () => {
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
