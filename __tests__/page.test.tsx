import { render, screen } from '@testing-library/react'
import { withNuqsTestingAdapter } from 'nuqs/adapters/testing'
import { describe, it, expect, vi } from 'vitest'
import Home from '../app/page'

vi.mock('@clerk/nextjs', () => ({
  Show: ({ when, children }: { when: string; children: React.ReactNode }) =>
    when === 'signed-out' ? <>{children}</> : null,
  UserButton: () => null,
}))

// The hero's search suggests tools and opens their pages: it reads the router and the sign-in.
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

vi.mock('convex/react', async () => {
  const { getFunctionName } = await import('convex/server')
  return {
    useConvexAuth: () => ({ isLoading: false, isAuthenticated: false }),
    useQuery: (ref: Parameters<typeof getFunctionName>[0]) =>
      getFunctionName(ref) === 'tools:publicCategoryCounts'
        ? {
            total: 0,
            byCategory: { power_tools: 0, hand_tools: 0, garden: 0, kitchen: 0, camping: 0, cleaning: 0, other: 0 },
          }
        : [],
  }
})

const renderHome = () => render(<Home />, { wrapper: withNuqsTestingAdapter() })

describe('Home page', () => {
  it('renders without crashing', () => {
    const { container } = renderHome()
    expect(container.firstChild).toBeInTheDocument()
  })

  it('shows the hero with search, the public feed with categories, and a How it works button', () => {
    renderHome()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/borrow what you need/i)
    expect(screen.getByRole('combobox', { name: /search tools/i })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Categories' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Available now' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /how it works/i })).toBeInTheDocument()
  })

  it('offers "Lend a tool" in the header', () => {
    renderHome()
    const lend = screen.getAllByRole('link', { name: /lend a tool/i })
    expect(lend.map((link) => link.getAttribute('href'))).toContain('/listings/new')
  })
})
