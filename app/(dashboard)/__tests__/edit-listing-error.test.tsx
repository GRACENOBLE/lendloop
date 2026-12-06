import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
const reloadPage = vi.hoisted(() => vi.fn())
// The real one reloads the window, which jsdom can't do.
vi.mock('@/components/common/ReloadButton', () => ({
  ReloadButton: () => (
    <button type="button" onClick={reloadPage}>
      Try again
    </button>
  ),
}))

import EditListingError from '../listings/[toolId]/edit/error'

describe('edit listing error boundary', () => {
  it('explains the listing could not be loaded, logs the error and offers a way out', async () => {
    const user = userEvent.setup()
    const retry = vi.fn()
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const error = new Error('ArgumentValidationError')
    render(<EditListingError error={error} retry={retry} />)

    expect(screen.getByRole('heading', { name: /couldn.t load this listing/i })).toBeInTheDocument()
    expect(screen.queryByText(/ArgumentValidationError/)).not.toBeInTheDocument()
    expect(log).toHaveBeenCalledWith(error)
    expect(screen.getByRole('link', { name: /back to the board/i })).toHaveAttribute('href', '/tools')

    await user.click(screen.getByRole('button', { name: /try again/i }))
    expect(reloadPage).toHaveBeenCalledTimes(1)
    expect(retry).not.toHaveBeenCalled()
  })
})
