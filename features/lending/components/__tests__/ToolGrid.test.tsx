import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ToolGrid, ToolGridSkeleton } from '../ToolGrid'

const grid = (container: HTMLElement) => container.querySelector('.\\@container > div')

describe('ToolGrid', () => {
  it('sizes its columns by its own width, up to four', () => {
    const { container } = render(<ToolGrid><p>a</p></ToolGrid>)
    expect(container.firstElementChild).toHaveClass('@container')
    expect(grid(container)).toHaveClass('grid-cols-1', '@lg:grid-cols-2', '@2xl:grid-cols-3', '@4xl:grid-cols-4')
  })

  it('takes a fifth column only on screens 1720px wide or more (monitors, not a 1600px laptop)', () => {
    const { container } = render(<ToolGrid><p>a</p></ToolGrid>)
    expect(grid(container)).toHaveClass('min-[1720px]:@4xl:grid-cols-5')
    expect(grid(container)?.className).not.toMatch(/@5xl:/)
  })

  it('starts at two columns when dense, for the home feed', () => {
    const { container } = render(<ToolGrid dense><p>a</p></ToolGrid>)
    expect(grid(container)).toHaveClass('grid-cols-2', '@2xl:grid-cols-3', '@4xl:grid-cols-4')
  })

  it('shows placeholder cards while loading', () => {
    render(<ToolGridSkeleton count={3} />)
    expect(screen.getByTestId('tool-grid-skeleton')).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByTestId('tool-grid-skeleton').querySelectorAll('.aspect-square')).toHaveLength(3)
  })
})
