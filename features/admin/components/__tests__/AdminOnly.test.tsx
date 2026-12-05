import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

const role = vi.hoisted(() => ({ value: undefined as 'admin' | 'user' | undefined }))
vi.mock('../../hooks/useRole', () => ({ useRole: () => role.value }))

import { AdminOnly } from '../AdminOnly'

const renderGate = () =>
  render(
    <AdminOnly>
      <p>Secret stuff</p>
    </AdminOnly>,
  )

describe('AdminOnly', () => {
  it('shows a skeleton until the role is known', () => {
    role.value = undefined
    renderGate()
    expect(screen.getByTestId('request-list-skeleton')).toBeInTheDocument()
    expect(screen.queryByText('Secret stuff')).not.toBeInTheDocument()
  })

  it('turns plain users away, back to the board', () => {
    role.value = 'user'
    renderGate()
    expect(screen.getByText('This page is for admins.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /back to the board/i })).toHaveAttribute('href', '/tools')
    expect(screen.queryByText('Secret stuff')).not.toBeInTheDocument()
  })

  it('shows admins the page', () => {
    role.value = 'admin'
    renderGate()
    expect(screen.getByText('Secret stuff')).toBeInTheDocument()
  })
})
