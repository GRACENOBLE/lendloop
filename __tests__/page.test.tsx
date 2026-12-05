import { render } from '@testing-library/react'
import { describe, it, expect, vi } from 'vitest'
import Home from '../app/page'

vi.mock('@clerk/nextjs', () => ({
  Show: ({ when, children }: { when: string; children: React.ReactNode }) =>
    when === 'signed-out' ? <>{children}</> : null,
  UserButton: () => null,
}))

describe('Home page', () => {
  it('renders without crashing', () => {
    const { container } = render(<Home />)
    expect(container.firstChild).toBeInTheDocument()
  })
})
