import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SidebarProvider } from '@/components/ui/sidebar'

interface MockUser {
  fullName: string | null
  imageUrl: string
  primaryEmailAddress: { emailAddress: string } | null
}

const clerk = vi.hoisted(() => ({
  user: null as MockUser | null,
  signOut: vi.fn(),
  openUserProfile: vi.fn(),
}))
const posthog = vi.hoisted(() => ({ reset: vi.fn() }))

vi.mock('@clerk/nextjs', () => ({
  useUser: () => ({ isLoaded: true, isSignedIn: clerk.user !== null, user: clerk.user }),
  useClerk: () => ({ signOut: clerk.signOut, openUserProfile: clerk.openUserProfile }),
}))
vi.mock('posthog-js', () => ({ default: { reset: posthog.reset } }))

import { SidebarUser, initialsOf } from '../SidebarUser'

beforeEach(() => {
  clerk.user = {
    fullName: 'Ada Lovelace',
    imageUrl: 'https://img.example.com/ada.png',
    primaryEmailAddress: { emailAddress: 'ada@example.com' },
  }
  clerk.signOut.mockReset()
  clerk.openUserProfile.mockReset()
  posthog.reset.mockReset()
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
})

const renderUser = () =>
  render(
    <SidebarProvider>
      <SidebarUser />
    </SidebarProvider>,
  )

const trigger = () => screen.getByRole('button', { name: /ada lovelace/i })

describe('initialsOf', () => {
  it('takes the first letters of the first two names', () => {
    expect(initialsOf('Ada Lovelace', 'ada@example.com')).toBe('AL')
    expect(initialsOf('ada king lovelace', null)).toBe('AK')
  })

  it('falls back to the email, then a question mark', () => {
    expect(initialsOf(null, 'ada@example.com')).toBe('A')
    expect(initialsOf('  ', null)).toBe('?')
  })
})

describe('SidebarUser', () => {
  it('is a sidebar menu row like the nav items: the avatar first, then the name', () => {
    renderUser()
    const button = trigger()
    expect(button).toHaveAttribute('data-sidebar', 'menu-button')
    expect(button).toHaveClass('hover:bg-background/60')
    const avatar = button.querySelector('[data-slot="avatar"]')
    expect(avatar).toHaveClass('size-8')
    expect(button).toHaveClass('p-0', 'group-data-[collapsible=icon]:p-0!')
    expect(button.lastElementChild).toHaveTextContent('Ada Lovelace')
    expect(avatar?.compareDocumentPosition(button.lastElementChild as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('names itself by the email when there is no name', () => {
    clerk.user = { ...clerk.user!, fullName: null }
    renderUser()
    expect(screen.getByRole('button', { name: /ada@example.com/i })).toBeInTheDocument()
  })

  it('renders nothing without a signed-in user', () => {
    clerk.user = null
    renderUser()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it("opens on the user's name and email", async () => {
    renderUser()
    await userEvent.click(trigger())
    const menu = screen.getByRole('menu')
    expect(menu).toHaveTextContent('Ada Lovelace')
    expect(menu).toHaveTextContent('ada@example.com')
  })

  it("opens Clerk's profile from Manage account", async () => {
    renderUser()
    await userEvent.click(trigger())
    await userEvent.click(screen.getByRole('menuitem', { name: /manage account/i }))
    expect(clerk.openUserProfile).toHaveBeenCalled()
  })

  it('signs out back to the home page', async () => {
    renderUser()
    await userEvent.click(trigger())
    await userEvent.click(screen.getByRole('menuitem', { name: /sign out/i }))
    expect(posthog.reset).toHaveBeenCalledOnce()
    expect(clerk.signOut).toHaveBeenCalledWith({ redirectUrl: '/' })
  })
})
