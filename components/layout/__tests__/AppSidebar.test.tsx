import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { SidebarProvider } from '@/components/ui/sidebar'
import { TooltipProvider } from '@/components/ui/tooltip'

const nav = vi.hoisted(() => ({ pathname: '/tools', pending: false }))
vi.mock('next/navigation', () => ({ usePathname: () => nav.pathname }))
// Every link reports the same status here: a test can make them all pending at once.
vi.mock('next/link', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/link')>()),
  useLinkStatus: () => ({ pending: nav.pending }),
}))
vi.mock('../SidebarUser', () => ({ SidebarUser: () => <div data-testid="sidebar-user" /> }))
// users.me: undefined while loading, null signed out, else the profile (only isAdmin matters here).
const convex = vi.hoisted(() => ({ me: undefined as { isAdmin: boolean } | null | undefined }))
vi.mock('convex/react', async () => {
  const { getFunctionName } = await import('convex/server')
  return {
    useQuery: (ref: Parameters<typeof getFunctionName>[0]) => {
      if (getFunctionName(ref) !== 'users:me') throw new Error('unexpected query')
      return convex.me
    },
  }
})

import { AppSidebar, isActivePath, navItems } from '../AppSidebar'

beforeEach(() => {
  nav.pathname = '/tools'
  nav.pending = false
  convex.me = { isAdmin: false }
  // Desktop viewport: shadcn's useIsMobile reads matchMedia.
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
})

// The app provides TooltipProvider globally (app/providers.tsx).
const renderSidebar = (open = true) =>
  render(
    <TooltipProvider>
      <SidebarProvider defaultOpen={open}>
        <AppSidebar />
      </SidebarProvider>
    </TooltipProvider>,
  )

describe('AppSidebar navItems', () => {
  it('puts the lending pages first, then settings, then the admin pages', () => {
    expect(navItems.map(({ title, url, group }) => [title, url, group])).toEqual([
      ['Tools', '/tools', 'lending'],
      ['My listings', '/listings', 'lending'],
      ['My requests', '/requests', 'lending'],
      ['Saved items', '/bookmarks', 'lending'],
      ['Incoming requests', '/incoming', 'lending'],
      ['Settings', '/settings', 'account'],
      ['All loans', '/admin/loans', 'admin'],
    ])
    for (const item of navItems) expect(item.icon).toBeTruthy()
  })
})

describe('isActivePath', () => {
  it('matches the page and the pages under it, not ones that merely share a prefix', () => {
    expect(isActivePath('/tools', '/tools')).toBe(true)
    expect(isActivePath('/tools/abc', '/tools')).toBe(true)
    expect(isActivePath('/toolshed', '/tools')).toBe(false)
    expect(isActivePath('/listings/new', '/listings')).toBe(true)
  })
})

describe('AppSidebar', () => {
  it('folds to an icon rail rather than hiding, in the inset layout', () => {
    const { container } = renderSidebar(false)
    const sidebar = container.querySelector('[data-slot="sidebar"]')
    expect(sidebar).toHaveAttribute('data-variant', 'inset')
    expect(sidebar).toHaveAttribute('data-collapsible', 'icon')
    expect(sidebar).toHaveAttribute('data-state', 'collapsed')
  })

  it('leads to the board from the logo: signed in, the home page redirects there anyway', () => {
    renderSidebar()
    expect(screen.getByRole('link', { name: 'LendLoop home' })).toHaveAttribute('href', '/tools')
  })

  it("marks the current page's item, including on pages under it", () => {
    nav.pathname = '/tools/abc'
    renderSidebar()
    expect(screen.getByRole('link', { name: 'Tools' })).toHaveAttribute('data-active', 'true')
    expect(screen.getByRole('link', { name: 'My listings' })).toHaveAttribute('data-active', 'false')
  })

  it('links every item and ends with the user row in the footer', () => {
    convex.me = { isAdmin: true }
    const { container } = renderSidebar()
    for (const item of navItems) {
      expect(screen.getByRole('link', { name: item.title })).toHaveAttribute('href', item.url)
    }
    const footer = container.querySelector('[data-slot="sidebar-footer"]')
    expect(footer).toContainElement(screen.getByTestId('sidebar-user'))
  })

  it('marks a clicked item while its page is on its way, and nothing otherwise', () => {
    renderSidebar()
    expect(document.querySelector('[data-pending]')).not.toBeInTheDocument()
  })

  it('lights a clicked item at once, and unlights the current page, so only one is lit', () => {
    nav.pending = true
    const { container } = renderSidebar()
    const tools = screen.getByRole('link', { name: 'Tools' })
    expect(tools.querySelector('[data-pending]')).toBeInTheDocument()
    // The pending item takes the white chip before the page answers...
    expect(tools).toHaveClass('has-[[data-pending]]:bg-background')
    // ...and while one is pending, the lit item that isn't lets go of it.
    expect(container.querySelector('[data-slot="sidebar-content"]')).toHaveClass('group/nav')
    expect(tools).toHaveClass(
      'has-[[data-pending]]:font-medium',
      'group-has-[[data-pending]]/nav:data-active:not-has-[[data-pending]]:bg-transparent',
      'group-has-[[data-pending]]/nav:data-active:not-has-[[data-pending]]:font-normal',
    )
  })

  it('spaces the menu buttons apart, expanded and collapsed', () => {
    const { container } = renderSidebar()
    const menus = container.querySelectorAll('[data-slot="sidebar-menu"]')
    expect(menus).toHaveLength(2)
    for (const menu of menus) expect(menu).toHaveClass('gap-1', 'group-data-[collapsible=icon]:gap-2')
  })

  it('keeps the logo in the same place expanded and collapsed, centered over the nav icons', () => {
    renderSidebar()
    const link = screen.getByRole('link', { name: 'LendLoop home' })
    // The header pads 0.5rem and the link 2px, so the 28px mark centers 24px in: where the
    // menu buttons (0.5rem group + 0.5rem button padding) center their 16px icons, in both states.
    expect(link).toHaveClass('px-0.5')
    expect(link.className).not.toMatch(/collapsible=icon\]:(px-|pl-|justify-)/)
  })

  it('keeps the logo the same size on the collapsed rail as expanded', () => {
    renderSidebar(false)
    const mark = screen.getByRole('link', { name: 'LendLoop home' }).querySelector('svg')
    expect(mark).toHaveClass('h-7')
    expect(mark?.getAttribute('class')).not.toMatch(/collapsible=icon\]:h-/)
  })

  it('shows the Admin group to admins, under the other groups', () => {
    convex.me = { isAdmin: true }
    const { container } = renderSidebar()
    expect(screen.getByText('Admin')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'All loans' })).toHaveAttribute('href', '/admin/loans')
    const menus = container.querySelectorAll('[data-slot="sidebar-menu"]')
    expect(menus).toHaveLength(3)
    expect(menus[2]).toContainElement(screen.getByRole('link', { name: 'All loans' }))
  })

  it('lights All loans on its page', () => {
    convex.me = { isAdmin: true }
    nav.pathname = '/admin/loans'
    renderSidebar()
    expect(screen.getByRole('link', { name: 'All loans' })).toHaveAttribute('data-active', 'true')
  })

  it.each([
    ['not an admin', { isAdmin: false }],
    ['signed out', null],
    ['still loading', undefined],
  ])('hides the Admin group when %s', (_, me) => {
    convex.me = me
    renderSidebar()
    expect(screen.queryByText('Admin')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'All loans' })).not.toBeInTheDocument()
  })
})
