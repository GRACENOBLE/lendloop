import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { SidebarProvider } from '@/components/ui/sidebar'
import { TooltipProvider } from '@/components/ui/tooltip'

const nav = vi.hoisted(() => ({ pathname: '/tools' }))
vi.mock('next/navigation', () => ({ usePathname: () => nav.pathname }))
vi.mock('../SidebarUser', () => ({ SidebarUser: () => <div data-testid="sidebar-user" /> }))

import { AppSidebar, isActivePath, navItems } from '../AppSidebar'

beforeEach(() => {
  nav.pathname = '/tools'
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
  it('puts the lending pages first, then dashboard and settings', () => {
    expect(navItems.map(({ title, url, group }) => [title, url, group])).toEqual([
      ['Board', '/tools', 'lending'],
      ['My listings', '/listings', 'lending'],
      ['My requests', '/requests', 'lending'],
      ['Bookmarks', '/bookmarks', 'lending'],
      ['Incoming requests', '/incoming', 'lending'],
      ['Dashboard', '/dashboard', 'account'],
      ['Settings', '/settings', 'account'],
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
    expect(screen.getByRole('link', { name: 'Board' })).toHaveAttribute('data-active', 'true')
    expect(screen.getByRole('link', { name: 'My listings' })).toHaveAttribute('data-active', 'false')
  })

  it('links every item and ends with the user row in the footer', () => {
    const { container } = renderSidebar()
    for (const item of navItems) {
      expect(screen.getByRole('link', { name: item.title })).toHaveAttribute('href', item.url)
    }
    const footer = container.querySelector('[data-slot="sidebar-footer"]')
    expect(footer).toContainElement(screen.getByTestId('sidebar-user'))
  })

  it('spaces the menu buttons apart, expanded and collapsed', () => {
    const { container } = renderSidebar()
    const menus = container.querySelectorAll('[data-slot="sidebar-menu"]')
    expect(menus).toHaveLength(2)
    for (const menu of menus) expect(menu).toHaveClass('gap-1', 'group-data-[collapsible=icon]:gap-2')
  })
})
