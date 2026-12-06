import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CategoryNav } from '../CategoryNav'

const counts = {
  total: 5,
  byCategory: { power_tools: 1, hand_tools: 0, garden: 3, kitchen: 1, camping: 0, cleaning: 0, other: 0 },
}

describe('CategoryNav', () => {
  it('lists every category after "All tools"', () => {
    render(<CategoryNav value={null} onChange={() => {}} />)
    const group = screen.getByRole('group', { name: 'Categories' })
    const names = screen.getAllByRole('button').map((b) => b.textContent)
    expect(group).toBeInTheDocument()
    expect(names).toEqual(['All tools', 'Power tools', 'Hand tools', 'Garden', 'Kitchen', 'Camping', 'Cleaning', 'Other'])
  })

  it('marks the selected category as pressed', () => {
    render(<CategoryNav value="garden" onChange={() => {}} />)
    expect(screen.getByRole('button', { name: /^garden/i })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /^all tools/i })).toHaveAttribute('aria-pressed', 'false')
  })

  it('shows how many tools are available in each', () => {
    render(<CategoryNav value={null} onChange={() => {}} counts={counts} />)
    expect(screen.getByRole('button', { name: /^all tools/i })).toHaveTextContent('5 available')
    expect(screen.getByRole('button', { name: /^garden/i })).toHaveTextContent('3 available')
    expect(screen.getByRole('button', { name: /^camping/i })).toHaveTextContent('0 available')
  })

  it('reports the chosen category, or null for all', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<CategoryNav value="garden" onChange={onChange} />)
    await user.click(screen.getByRole('button', { name: /^kitchen/i }))
    expect(onChange).toHaveBeenLastCalledWith('kitchen')
    await user.click(screen.getByRole('button', { name: /^all tools/i }))
    expect(onChange).toHaveBeenLastCalledWith(null)
  })
})
