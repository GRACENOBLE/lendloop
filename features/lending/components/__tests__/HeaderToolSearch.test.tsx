import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { withNuqsTestingAdapter, type UrlUpdateEvent } from 'nuqs/adapters/testing'

const nav = vi.hoisted(() => ({ pathname: '/tools', push: vi.fn() }))
vi.mock('next/navigation', () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ push: nav.push }),
}))

import { HeaderToolSearch } from '../HeaderToolSearch'

beforeEach(() => {
  nav.pathname = '/tools'
  nav.push.mockReset()
})

function setup(searchParams = '') {
  const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>()
  render(<HeaderToolSearch />, { wrapper: withNuqsTestingAdapter({ searchParams, onUrlUpdate }) })
  return { onUrlUpdate, box: screen.getByRole('searchbox', { name: /search tools/i }) }
}

describe('HeaderToolSearch', () => {
  it('filters the board in place, keeping its category', async () => {
    const user = userEvent.setup()
    const { box, onUrlUpdate } = setup('?category=garden')
    await user.type(box, 'rake{Enter}')
    expect(onUrlUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ queryString: '?category=garden&q=rake' }))
    expect(nav.push).not.toHaveBeenCalled()
  })

  it('shows the board search from the URL', () => {
    const { box } = setup('?q=tent')
    expect(box).toHaveValue('tent')
  })

  it('opens the board with the results from any other page', async () => {
    const user = userEvent.setup()
    nav.pathname = '/listings'
    const { box, onUrlUpdate } = setup()
    await user.type(box, ' tile saw {Enter}')
    expect(nav.push).toHaveBeenCalledWith('/tools?q=tile%20saw')
    expect(onUrlUpdate).not.toHaveBeenCalled()
  })

  it('opens the whole board when submitted empty from another page', async () => {
    const user = userEvent.setup()
    nav.pathname = '/tools/abc'
    const { box } = setup()
    await user.click(box)
    await user.keyboard('{Enter}')
    expect(nav.push).toHaveBeenCalledWith('/tools')
  })
})
