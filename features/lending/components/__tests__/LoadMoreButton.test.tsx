import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LoadMoreButton } from '../LoadMoreButton'

describe('LoadMoreButton', () => {
  it('loads more on click', async () => {
    const onClick = vi.fn()
    render(<LoadMoreButton loading={false} onClick={onClick} />)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Load more' }))
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('is disabled and says so while more load', () => {
    render(<LoadMoreButton loading onClick={() => {}} />)
    expect(screen.getByRole('button', { name: 'Loading…' })).toBeDisabled()
  })
})
