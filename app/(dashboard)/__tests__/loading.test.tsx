import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import DashboardLoading from '../loading'

describe('dashboard loading', () => {
  it('fills the content area under the top bar with the spinning logo, centered', () => {
    render(<DashboardLoading />)
    const status = screen.getByRole('status', { name: 'Loading' })
    expect(status.parentElement).toHaveClass('flex', 'flex-1', 'items-center', 'justify-center')
  })
})
