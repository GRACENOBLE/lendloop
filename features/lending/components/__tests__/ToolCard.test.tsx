import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { ToolCard } from '../ToolCard'
import { drill } from './fixtures'

const photoCorner = () => screen.getByTestId('tool-card-badges')

describe('ToolCard', () => {
  it('links the photo and name to the tool page, with no category line', () => {
    render(<ToolCard tool={drill} />)
    const link = screen.getByRole('link', { name: /cordless drill/i })
    expect(link).toHaveAttribute('href', `/tools/${drill._id}`)
    expect(within(link).getByText('Cordless drill')).toBeInTheDocument()
    expect(screen.queryByText('Power tools')).not.toBeInTheDocument()
  })

  it("puts availability over the photo's top-left corner", () => {
    render(<ToolCard tool={drill} availability="on_loan" />)
    expect(photoCorner()).toHaveClass('absolute', 'top-2.5', 'left-2.5')
    expect(within(photoCorner()).getByText('On loan')).toBeInTheDocument()
  })

  it('shows "Yours" beside the availability on my own tools', () => {
    render(<ToolCard tool={drill} availability="available" isMine />)
    expect(within(photoCorner()).getByText('Available')).toBeInTheDocument()
    expect(within(photoCorner()).getByText('Yours')).toBeInTheDocument()
  })

  it('has no badge corner when there is nothing to show (the public feed)', () => {
    render(<ToolCard tool={drill} />)
    expect(screen.queryByTestId('tool-card-badges')).not.toBeInTheDocument()
  })

  it("keeps the action over the photo's top-right corner, outside the link", () => {
    render(<ToolCard tool={drill} action={<button type="button">Bookmark</button>} />)
    const button = screen.getByRole('button', { name: 'Bookmark' })
    expect(button.parentElement).toHaveClass('absolute', 'top-2.5', 'right-2.5')
    expect(screen.getByRole('link')).not.toContainElement(button)
  })
})
