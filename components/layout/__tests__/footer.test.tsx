import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { LEGAL } from '@/lib/legal'
import Footer from '../footer'

describe('Footer', () => {
  it('is a muted strip, not a rule, with the year, and links to the privacy policy, the terms and the contact address', () => {
    render(<Footer />)
    const footer = screen.getByRole('contentinfo')
    expect(footer).toHaveClass('bg-muted', 'rounded-2xl')
    expect(footer.className).not.toMatch(/\bborder/)
    expect(footer).toHaveTextContent(`© ${new Date().getFullYear()} LendLoop`)
    const nav = within(footer).getByRole('navigation', { name: 'Legal' })
    expect(within(nav).getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy')
    expect(within(nav).getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms')
    expect(within(nav).getByRole('link', { name: 'Contact' })).toHaveAttribute('href', `mailto:${LEGAL.contactEmail}`)
  })
})
