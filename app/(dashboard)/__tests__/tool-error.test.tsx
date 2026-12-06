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

import ToolError from '../tools/[toolId]/error'

describe('tool detail error boundary', () => {
  it('explains the tool could not be loaded and offers a way out', async () => {
    const user = userEvent.setup()
    const retry = vi.fn()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<ToolError error={new Error('ArgumentValidationError')} retry={retry} />)

    expect(screen.getByRole('heading', { name: /couldn.t load this tool/i })).toBeInTheDocument()
    expect(screen.queryByText(/ArgumentValidationError/)).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /back to the board/i })).toHaveAttribute('href', '/tools')

    await user.click(screen.getByRole('button', { name: /try again/i }))
    expect(reloadPage).toHaveBeenCalledTimes(1)
    expect(retry).not.toHaveBeenCalled()
  })
})
