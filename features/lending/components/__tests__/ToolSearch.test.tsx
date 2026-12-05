import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { withNuqsTestingAdapter, type UrlUpdateEvent } from 'nuqs/adapters/testing'
import { ToolSearch } from '../ToolSearch'

function setup(searchParams = '') {
  const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>()
  render(<ToolSearch />, { wrapper: withNuqsTestingAdapter({ searchParams, onUrlUpdate }) })
  return { onUrlUpdate, box: screen.getByRole('searchbox', { name: /search tools/i }) }
}

describe('ToolSearch', () => {
  it('shows the search from the URL', () => {
    const { box } = setup('?q=tent')
    expect(screen.getByRole('search')).toBeInTheDocument()
    expect(box).toHaveValue('tent')
  })

  it('searches on submit, not on every keystroke', async () => {
    const user = userEvent.setup()
    const { box, onUrlUpdate } = setup()
    await user.type(box, 'ladder')
    expect(onUrlUpdate).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Search' }))
    expect(onUrlUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ queryString: '?q=ladder' }))
  })

  it('submits with Enter and keeps the other filters', async () => {
    const user = userEvent.setup()
    const { box, onUrlUpdate } = setup('?category=garden')
    await user.type(box, 'rake{Enter}')
    expect(onUrlUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({ queryString: '?category=garden&q=rake' }),
    )
  })

  it('clears the search when submitted empty', async () => {
    const user = userEvent.setup()
    const { box, onUrlUpdate } = setup('?q=tent')
    await user.clear(box)
    await user.keyboard('{Enter}')
    expect(onUrlUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ queryString: '' }))
  })
})

describe('ToolSearch, compact', () => {
  it('has no Search button and hands the value to onSearch instead of writing the URL', async () => {
    const user = userEvent.setup()
    const onSearch = vi.fn()
    const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>()
    render(<ToolSearch compact onSearch={onSearch} />, { wrapper: withNuqsTestingAdapter({ onUrlUpdate }) })
    expect(screen.queryByRole('button', { name: 'Search' })).not.toBeInTheDocument()

    await user.type(screen.getByRole('searchbox', { name: /search tools/i }), 'drill{Enter}')
    expect(onSearch).toHaveBeenCalledWith('drill')
    expect(onUrlUpdate).not.toHaveBeenCalled()
  })
})
