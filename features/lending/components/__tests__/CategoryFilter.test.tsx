import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ToolCategory } from '@/convex/tools'
import { CategoryFilter } from '../CategoryFilter'

function setup(selected: ToolCategory[] = []) {
  const onToggle = vi.fn()
  const onClear = vi.fn()
  render(<CategoryFilter selected={selected} onToggle={onToggle} onClear={onClear} />)
  return { onToggle, onClear, user: userEvent.setup() }
}

describe('CategoryFilter', () => {
  it('is a filter button with no badge while nothing is picked', () => {
    setup()
    const button = screen.getByRole('button', { name: 'Filter by category' })
    expect(button).toHaveAttribute('aria-haspopup', 'menu')
    expect(screen.queryByTestId('filter-count')).not.toBeInTheDocument()
  })

  it('shows how many categories are picked on a badge, and says so to screen readers', () => {
    setup(['garden', 'kitchen'])
    expect(screen.getByTestId('filter-count')).toHaveTextContent('2')
    expect(screen.getByRole('button', { name: 'Filter by category, 2 selected' })).toBeInTheDocument()
  })

  it('lists every category as a checkbox, ticked when picked', async () => {
    const { user } = setup(['garden'])
    await user.click(screen.getByRole('button', { name: /filter by category/i }))
    const items = screen.getAllByRole('menuitemcheckbox')
    expect(items).toHaveLength(7)
    expect(screen.getByRole('menuitemcheckbox', { name: 'Garden' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('menuitemcheckbox', { name: 'Kitchen' })).toHaveAttribute('aria-checked', 'false')
  })

  it('toggles a category and stays open for the next pick', async () => {
    const { user, onToggle } = setup()
    await user.click(screen.getByRole('button', { name: /filter by category/i }))
    await user.click(screen.getByRole('menuitemcheckbox', { name: 'Camping' }))
    expect(onToggle).toHaveBeenCalledWith('camping')
    expect(screen.getByRole('menu')).toBeInTheDocument()
  })

  it('clears every pick, and offers it only when something is picked', async () => {
    const { user, onClear } = setup(['garden'])
    await user.click(screen.getByRole('button', { name: /filter by category/i }))
    await user.click(screen.getByRole('menuitem', { name: 'Clear filters' }))
    expect(onClear).toHaveBeenCalled()
  })

  it('disables Clear filters when nothing is picked', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: /filter by category/i }))
    expect(screen.getByRole('menuitem', { name: 'Clear filters' })).toHaveAttribute('aria-disabled', 'true')
  })
})
