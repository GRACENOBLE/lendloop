import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { PageContainer } from '../PageHeader'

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

  it('fills the height under the top bar as a flex column when asked, so an empty state can fill it', () => {
    const { container, rerender } = render(<PageContainer>content</PageContainer>)
    expect(container.firstElementChild).not.toHaveClass('flex-1')
    rerender(<PageContainer fill>content</PageContainer>)
    expect(container.firstElementChild).toHaveClass('flex', 'flex-1', 'flex-col')
  })
})
