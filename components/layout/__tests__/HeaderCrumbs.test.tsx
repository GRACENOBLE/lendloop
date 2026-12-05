import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

const nav = vi.hoisted(() => ({ pathname: '/incoming' }))
vi.mock('next/navigation', () => ({ usePathname: () => nav.pathname }))

import { HeaderCrumbs, crumbsFor, showsCrumbs } from '../HeaderCrumbs'

beforeEach(() => {
  nav.pathname = '/incoming'
})

describe('showsCrumbs', () => {
  it('trades the search for a breadcrumb on Incoming requests and the admin pages only', () => {
    expect(showsCrumbs('/incoming')).toBe(true)
    expect(showsCrumbs('/admin/loans')).toBe(true)
    expect(showsCrumbs('/admin/lenders')).toBe(true)
    for (const path of ['/tools', '/tools/abc', '/listings', '/requests', '/bookmarks']) {
      expect(showsCrumbs(path)).toBe(false)
    }
  })
})

describe('crumbsFor', () => {
  it("names the sidebar group, then the page, as the sidebar does", () => {
    expect(crumbsFor('/incoming')).toEqual([{ label: 'Lending' }, { label: 'Incoming requests' }])
    expect(crumbsFor('/admin/lenders')).toEqual([{ label: 'Admin' }, { label: 'Lenders' }])
  })

  it('has nothing for a page outside the nav', () => {
    expect(crumbsFor('/elsewhere')).toEqual([])
  })
})

describe('HeaderCrumbs', () => {
  it('shows the breadcrumb on Incoming requests, the page itself marked current', () => {
    render(<HeaderCrumbs />)
    const trail = screen.getByRole('navigation', { name: 'breadcrumb' })
    expect(trail).toHaveTextContent('Lending')
    expect(screen.getByText('Incoming requests')).toHaveAttribute('aria-current', 'page')
  })

  it('shows nothing on pages that keep the search', () => {
    nav.pathname = '/tools'
    const { container } = render(<HeaderCrumbs />)
    expect(container).toBeEmptyDOMElement()
  })
})
