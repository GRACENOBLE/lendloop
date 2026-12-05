import { beforeEach, describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ProfileCard } from '../dashboard/ProfileCard'
import { LiveProfileCard } from '../dashboard/LiveProfileCard'
import { profileFromClerkUser } from '../dashboard/profileFromClerkUser'

/**
 * DashboardPage is an async Server Component, which Vitest (jsdom) cannot render.
 * We test its pieces: profileFromClerkUser (server fallback), ProfileCard (display) and
 * LiveProfileCard (Convex profile with fallback). The full page is covered by Playwright E2E.
 */

const useQuery = vi.hoisted(() => vi.fn())
vi.mock('convex/react', () => ({ useQuery }))

const alice = { uid: 'uid-abc', email: 'alice@example.com', displayName: 'Alice Example' }

describe('ProfileCard', () => {
  it('renders the display name prominently', () => {
    render(<ProfileCard profile={alice} />)
    expect(screen.getByText('Alice Example')).toBeInTheDocument()
  })

  it('renders the email', () => {
    render(<ProfileCard profile={alice} />)
    expect(screen.getByText('alice@example.com')).toBeInTheDocument()
  })

  it('renders the uid in a smaller style', () => {
    render(<ProfileCard profile={alice} />)
    const uidEl = screen.getByText('uid-abc')
    expect(uidEl).toBeInTheDocument()
    expect(uidEl.className).toContain('mono')
  })

  it('omits the email line when there is no email', () => {
    const { container } = render(<ProfileCard profile={{ ...alice, email: null }} />)
    expect(container.querySelectorAll('p')).toHaveLength(2)
  })
})

describe('LiveProfileCard', () => {
  const sessionProfile = { uid: 'session-uid', email: 'bob@example.com', displayName: 'Bob From Session' }

  beforeEach(() => useQuery.mockReset())

  it('shows session data while the Convex profile loads', () => {
    useQuery.mockReturnValue(undefined)
    render(<LiveProfileCard fallback={sessionProfile} />)
    expect(screen.getByText('Bob From Session')).toBeInTheDocument()
    expect(screen.getByText('session-uid')).toBeInTheDocument()
  })

  it('shows session data when Convex has no identity for the user', () => {
    useQuery.mockReturnValue(null)
    render(<LiveProfileCard fallback={sessionProfile} />)
    expect(screen.getByText('Bob From Session')).toBeInTheDocument()
  })

  it('shows the Convex profile once loaded', () => {
    useQuery.mockReturnValue({ ...sessionProfile, displayName: 'Bob Updated', photoUrl: null })
    render(<LiveProfileCard fallback={sessionProfile} />)
    expect(screen.getByText('Bob Updated')).toBeInTheDocument()
    expect(screen.queryByText('Bob From Session')).not.toBeInTheDocument()
  })
})

describe('profileFromClerkUser', () => {
  it('uses the full name, primary email and Clerk id', () => {
    expect(
      profileFromClerkUser({
        id: 'user_123',
        fullName: 'Ada Lovelace',
        primaryEmailAddress: { emailAddress: 'ada@example.com' },
      }),
    ).toEqual({ uid: 'user_123', email: 'ada@example.com', displayName: 'Ada Lovelace' })
  })

  it('falls back to the email, then "User", for the display name', () => {
    expect(
      profileFromClerkUser({ id: 'u', fullName: null, primaryEmailAddress: { emailAddress: 'x@y.z' } }).displayName,
    ).toBe('x@y.z')
    expect(profileFromClerkUser({ id: 'u', fullName: null, primaryEmailAddress: null })).toEqual({
      uid: 'u',
      email: null,
      displayName: 'User',
    })
  })
})
