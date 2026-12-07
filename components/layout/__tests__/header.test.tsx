import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('../HeaderSearch', () => ({ HeaderSearch: () => <div data-testid="header-search" /> }))
vi.mock('../NavAuth', () => ({ NavAuth: () => <nav aria-label="Account" /> }))

import Header from '../header'

describe('Header (home page)', () => {
  it('lays out the logo, the search in the middle, then the account buttons', () => {
    render(<Header />)
    const row = screen.getByTestId('header-search').parentElement!
    expect([...row.children].map((child) => child.getAttribute('data-testid') ?? child.tagName)).toEqual([
      'A',
      'header-search',
      'DIV',
    ])
    // Three columns from md, the middle one centered and capped; on phones the search is
    // hidden and the logo and buttons take the two ends.
    expect(row).toHaveClass('grid', 'grid-cols-[1fr_auto]', 'md:grid-cols-[1fr_minmax(0,32rem)_1fr]')
    expect(row.lastElementChild).toHaveClass('justify-self-end')
    expect(row.lastElementChild).toContainElement(screen.getByRole('navigation', { name: 'Account' }))
  })
})
