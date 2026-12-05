import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ConvexError } from 'convex/values'
import { drillDetail } from './fixtures'

const mocks = vi.hoisted(() => ({
  remove: vi.fn(),
  push: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock('convex/react', async () => {
  const { getFunctionName } = await import('convex/server')
  return {
    useMutation: (ref: Parameters<typeof getFunctionName>[0]) => {
      if (getFunctionName(ref) !== 'tools:remove') throw new Error('unexpected mutation')
      return mocks.remove
    },
  }
})
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }))
vi.mock('sonner', () => ({ toast: mocks.toast }))

import { ListingActions } from '../ListingActions'

const mine = { ...drillDetail, isMine: true, canRemove: true }
const asAdmin = { ...drillDetail, isMine: false, canRemove: true }

beforeEach(() => {
  vi.clearAllMocks()
  mocks.remove.mockResolvedValue(null)
})

describe('ListingActions', () => {
  it('renders nothing for a neighbor who may neither edit nor remove', () => {
    const { container } = render(<ListingActions tool={drillDetail} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('lets the owner edit and remove their listing', () => {
    render(<ListingActions tool={mine} />)
    expect(screen.getByRole('link', { name: /edit listing/i })).toHaveAttribute(
      'href',
      `/listings/${drillDetail._id}/edit`,
    )
    expect(screen.getByRole('button', { name: /remove listing/i })).toBeInTheDocument()
  })

  it('lets an admin remove, but not edit, someone else’s listing', () => {
    render(<ListingActions tool={asAdmin} />)
    expect(screen.queryByRole('link', { name: /edit listing/i })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /remove listing/i })).toBeInTheDocument()
  })

  it('asks before removing, and does nothing when cancelled', async () => {
    const user = userEvent.setup()
    render(<ListingActions tool={mine} />)
    await user.click(screen.getByRole('button', { name: /remove listing/i }))
    expect(screen.getByRole('alertdialog', { name: /remove cordless drill\?/i })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /keep it/i }))
    expect(mocks.remove).not.toHaveBeenCalled()
  })

  it('removes the owner’s listing and goes to My listings', async () => {
    const user = userEvent.setup()
    render(<ListingActions tool={mine} />)
    await user.click(screen.getByRole('button', { name: /remove listing/i }))
    await user.click(screen.getByRole('button', { name: /^remove$/i }))
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/listings'))
    expect(mocks.remove).toHaveBeenCalledWith({ toolId: drillDetail._id })
    expect(mocks.toast.success).toHaveBeenCalledWith('Cordless drill was removed.')
  })

  it('tells an admin whose listing it is, and goes back to the board', async () => {
    const user = userEvent.setup()
    render(<ListingActions tool={asAdmin} />)
    await user.click(screen.getByRole('button', { name: /remove listing/i }))
    expect(screen.getByRole('alertdialog')).toHaveTextContent(/alice neighbor/i)
    await user.click(screen.getByRole('button', { name: /^remove$/i }))
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/tools'))
  })

  it('shows the server’s reason when removing fails', async () => {
    const user = userEvent.setup()
    mocks.remove.mockRejectedValue(
      new ConvexError({ code: 'conflict', message: 'this tool is on loan; mark it returned before removing it' }),
    )
    render(<ListingActions tool={mine} />)
    await user.click(screen.getByRole('button', { name: /remove listing/i }))
    await user.click(screen.getByRole('button', { name: /^remove$/i }))
    await waitFor(() =>
      expect(mocks.toast.error).toHaveBeenCalledWith('This tool is on loan; mark it returned before removing it'),
    )
    expect(mocks.push).not.toHaveBeenCalled()
  })
})
