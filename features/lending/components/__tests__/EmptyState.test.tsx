import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { PackageIcon } from '@hugeicons/core-free-icons'
import { EmptyState } from '../EmptyState'

describe('EmptyState', () => {
  it('shows its title, description and action', () => {
    render(<EmptyState icon={PackageIcon} title="Nothing here." description="Add something." action={<button type="button">Add</button>} />)
    expect(screen.getByText('Nothing here.')).toBeInTheDocument()
    expect(screen.getByText('Add something.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument()
  })

  it('grows to fill a flex column with room to spare (a PageContainer with fill), its contents centered', () => {
    render(<EmptyState icon={PackageIcon} title="Nothing here." />)
    expect(screen.getByText('Nothing here.').parentElement).toHaveClass('flex-1', 'justify-center')
  })
})
