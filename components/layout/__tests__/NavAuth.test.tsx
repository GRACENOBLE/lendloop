import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'

const signedIn = vi.hoisted(() => ({ value: false }))

vi.mock('@clerk/nextjs', () => ({
  Show: ({ when, children }: { when: 'signed-in' | 'signed-out'; children: React.ReactNode }) =>
    (when === 'signed-in') === signedIn.value ? <>{children}</> : null,
  UserButton: () => <div data-testid="user-button" />,
}))

import { NavAuth } from '../NavAuth'

describe('NavAuth', () => {
  beforeEach(() => {
    signedIn.value = false
  })

  it('renders a sign-in link when signed out', () => {
    render(<NavAuth />)
    expect(screen.getByRole('link', { name: /sign in/i })).toHaveAttribute('href', '/login')
    expect(screen.queryByTestId('user-button')).not.toBeInTheDocument()
  })

  it('renders the Clerk user button when signed in', () => {
    signedIn.value = true
    render(<NavAuth />)
    expect(screen.getByTestId('user-button')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /sign in/i })).not.toBeInTheDocument()
  })
})
