import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { LEGAL } from '@/lib/legal'

// The home header has the search and account buttons, each with its own tests.
vi.mock('@/components/layout/header', () => ({ default: () => <header>LendLoop header</header> }))

import PrivacyPage, { metadata as privacyMetadata } from '../privacy/page'
import TermsPage, { metadata as termsMetadata } from '../terms/page'

describe.each([
  ['Privacy policy', PrivacyPage, privacyMetadata],
  ['Terms of use', TermsPage, termsMetadata],
])('%s page', (title, Page, metadata) => {
  it('has its title, the date of this version, the operator and a mail link, under the header and over the footer', () => {
    render(<Page />)
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument()
    expect(screen.getByText(`Last updated ${LEGAL.lastUpdatedLabel}`)).toBeInTheDocument()
    expect(screen.getAllByText(new RegExp(LEGAL.operator)).length).toBeGreaterThan(0)
    for (const link of screen.getAllByRole('link', { name: LEGAL.contactEmail })) {
      expect(link).toHaveAttribute('href', `mailto:${LEGAL.contactEmail}`)
    }
    expect(screen.getByText('LendLoop header')).toBeInTheDocument()
    expect(screen.getByRole('contentinfo')).toBeInTheDocument()
    expect(metadata.title).toBe(`${title} · LendLoop`)
  })
})

describe('Privacy policy content', () => {
  it("names the services that handle data, and the rights and regulator under Uganda's law", () => {
    render(<PrivacyPage />)
    for (const provider of ['Clerk', 'Convex', 'Vercel', 'Cloudflare', 'n8n', 'Google', 'Sentry', 'PostHog']) {
      expect(screen.getAllByText(new RegExp(provider)).length).toBeGreaterThan(0)
    }
    expect(screen.getAllByText(/Data Protection and Privacy Act, 2019/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Personal Data Protection Office/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/do not sell/i).length).toBeGreaterThan(0)
  })

  it('keeps the security promise to private data, since available listings are public', () => {
    render(<PrivacyPage />)
    const security = screen.getByRole('region', { name: /Security/ })
    expect(security).toHaveTextContent(/account and loan details/)
    expect(security).toHaveTextContent(/available tools.*anyone can see/)
    expect(security).not.toHaveTextContent(/only answers requests from signed-in members/)
  })
})

describe('Terms of use content', () => {
  it("states the loan cap, that LendLoop isn't a party to loans, and Ugandan law", () => {
    render(<TermsPage />)
    expect(screen.getAllByText(/30 days/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/not a party/i).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/laws of Uganda/).length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: 'Privacy policy' })).toHaveAttribute('href', '/privacy')
  })
})
