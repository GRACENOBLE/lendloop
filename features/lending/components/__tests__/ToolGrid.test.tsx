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

  it("shapes each placeholder like a card: the photo, then one row with the name and the Save button's square", () => {
    render(<ToolGridSkeleton count={2} />)
    const rows = screen.getByTestId('tool-grid-skeleton').querySelectorAll('[data-part="title-row"]')
    expect(rows).toHaveLength(2)
    for (const row of rows) {
      expect(row).toHaveClass('flex', 'items-center', 'justify-between')
      expect(row.children).toHaveLength(2)
      expect(row.firstElementChild).toHaveClass('h-4', 'w-2/3')
      expect(row.lastElementChild).toHaveClass('size-5', 'shrink-0')
      // No second line under the name: cards have none.
      expect(row.nextElementSibling).toBeNull()
    }
  })

  it('leaves out the Save square on grids without the button (my listings)', () => {
    render(<ToolGridSkeleton count={2} action={false} />)
    for (const row of screen.getByTestId('tool-grid-skeleton').querySelectorAll('[data-part="title-row"]')) {
      expect(row.children).toHaveLength(1)
    }
  })
})
