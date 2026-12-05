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

  it('offers sign-in, then "Lend a tool", when signed out', () => {
    render(<NavAuth />)
    const signIn = screen.getByRole('link', { name: /sign in/i })
    const lend = screen.getByRole('link', { name: /lend a tool/i })
    expect(signIn).toHaveAttribute('href', '/login')
    expect(lend).toHaveAttribute('href', '/listings/new')
    expect(signIn.compareDocumentPosition(lend)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(screen.queryByTestId('user-button')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /go to the board/i })).not.toBeInTheDocument()
  })

  it('offers "Go to the board", then the Clerk user button, when signed in', () => {
    signedIn.value = true
    render(<NavAuth />)
    const board = screen.getByRole('link', { name: /go to the board/i })
    expect(board).toHaveAttribute('href', '/tools')
    expect(board.compareDocumentPosition(screen.getByTestId('user-button'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(screen.queryByRole('link', { name: /sign in/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /lend a tool/i })).not.toBeInTheDocument()
  })
})
