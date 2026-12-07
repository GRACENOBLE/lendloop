import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ReloadButton } from '../ReloadButton'

describe('ReloadButton', () => {
  it('reloads the page when clicked', async () => {
    const reload = vi.fn()
    render(<ReloadButton reload={reload} />)
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(reload).toHaveBeenCalledTimes(1)
  })
})
