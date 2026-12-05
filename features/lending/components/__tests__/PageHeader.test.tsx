import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { PageContainer, PageHeader } from '../PageHeader'

describe('PageContainer', () => {
  it("pads its sides like the top bar (px-4) and keeps the top gap small, so content lines up with the bar", () => {
    const { container } = render(<PageContainer>content</PageContainer>)
    const box = container.firstElementChild
    expect(box).toHaveClass('px-4', 'pt-2')
    expect(box?.className).not.toMatch(/sm:px-|\bpy-|sm:py-/)
  })

  it('lets a page widen or narrow it', () => {
    const { container } = render(<PageContainer className="max-w-none">content</PageContainer>)
    expect(container.firstElementChild).toHaveClass('max-w-none')
    expect(container.firstElementChild).not.toHaveClass('max-w-6xl')
  })
})

describe('PageHeader', () => {
  it('shows the title as the page heading, with the description and action', () => {
    render(<PageHeader title="My listings" description="Tools you lend." action={<button type="button">New</button>} />)
    expect(screen.getByRole('heading', { level: 1, name: 'My listings' })).toBeInTheDocument()
    expect(screen.getByText('Tools you lend.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'New' })).toBeInTheDocument()
  })
})
