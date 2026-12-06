import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { ToolCard } from '../ToolCard'
import { drill } from './fixtures'

const topLeft = () => screen.getByTestId('tool-card-badges')
const topRight = () => screen.getByTestId('tool-card-availability')

describe('ToolCard', () => {
  it('links the name to the tool page, stretched over the whole card, with no category line', () => {
    render(<ToolCard tool={drill} />)
    const link = screen.getByRole('link', { name: 'Cordless drill' })
    expect(link).toHaveAttribute('href', `/tools/${drill._id}`)
    // The link's ::after covers the card, so the photo is clickable too.
    expect(link).toHaveClass('after:absolute', 'after:inset-0')
    expect(screen.queryByText('Power tools')).not.toBeInTheDocument()
  })

  it('shows the photo without naming it again, since the name sits right under it', () => {
    const { container } = render(<ToolCard tool={drill} />)
    expect(container.querySelector('img')).toHaveAttribute('src', drill.imageUrl)
    expect(container.querySelector('img')).toHaveAttribute('alt', '')
  })

  it("puts availability over the photo's top-right corner", () => {
    render(<ToolCard tool={drill} availability="on_loan" />)
    expect(topRight()).toHaveClass('absolute', 'top-2.5', 'right-2.5')
    expect(within(topRight()).getByText('On loan')).toBeInTheDocument()
  })

  it('shows "Yours" over the top-left corner on my own tools', () => {
    render(<ToolCard tool={drill} availability="available" isMine />)
    expect(topLeft()).toHaveClass('absolute', 'top-2.5', 'left-2.5')
    expect(within(topLeft()).getByText('Yours')).toBeInTheDocument()
    expect(within(topRight()).getByText('Available')).toBeInTheDocument()
  })

  it('has no badges when there is nothing to show (the public feed)', () => {
    render(<ToolCard tool={drill} />)
    expect(screen.queryByTestId('tool-card-badges')).not.toBeInTheDocument()
    expect(screen.queryByTestId('tool-card-availability')).not.toBeInTheDocument()
  })

  it('puts the action at the end of the title row, above the stretched link and outside it', () => {
    render(<ToolCard tool={drill} action={<button type="button">Bookmark</button>} />)
    const button = screen.getByRole('button', { name: 'Bookmark' })
    const link = screen.getByRole('link')
    expect(link).not.toContainElement(button)
    expect(button.parentElement).toHaveClass('relative', 'z-10', 'shrink-0')
    // Same row as the name, after it.
    expect(button.parentElement!.parentElement).toBe(link.parentElement)
    expect(link.parentElement!.lastElementChild).toBe(button.parentElement)
  })
})
