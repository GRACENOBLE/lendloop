import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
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

const posthog = vi.hoisted(() => ({ capture: vi.fn() }))
vi.mock('posthog-js', () => ({ default: posthog }))

import { RemoveListingButton } from '../RemoveListingButton'

const mine = { ...drillDetail, isMine: true, canEdit: true, canRemove: true }
const asAdmin = { ...drillDetail, canEdit: false, canRemove: true }

beforeEach(() => {
  vi.clearAllMocks()
  mocks.remove.mockResolvedValue(null)
})

describe('RemoveListingButton', () => {
  it('renders nothing when the caller may not remove the tool', () => {
    const { container } = render(<RemoveListingButton tool={drillDetail} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('asks the owner to confirm before deleting', async () => {
    const user = userEvent.setup()
    render(<RemoveListingButton tool={mine} />)
    await user.click(screen.getByRole('button', { name: 'Delete listing' }))

    const dialog = screen.getByRole('dialog', { name: 'Delete Cordless drill?' })
    expect(dialog).toHaveTextContent(/pending requests for it are declined/i)
    expect(dialog).not.toHaveTextContent(/admin/i)
    expect(mocks.remove).not.toHaveBeenCalled()
  })

  it('does nothing when cancelled', async () => {
    const user = userEvent.setup()
    render(<RemoveListingButton tool={mine} />)
    await user.click(screen.getByRole('button', { name: 'Delete listing' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(mocks.remove).not.toHaveBeenCalled()
  })

  it("deletes the owner's listing and goes to My listings", async () => {
    const user = userEvent.setup()
    render(<RemoveListingButton tool={mine} />)
    await user.click(screen.getByRole('button', { name: 'Delete listing' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete listing' }))

    expect(mocks.remove).toHaveBeenCalledWith({ toolId: mine._id })
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith('Cordless drill was deleted.'))
    expect(mocks.push).toHaveBeenCalledWith('/listings')
    expect(posthog.capture).toHaveBeenCalledWith('listing_removed', { actor_role: 'owner' })
  })

  it("words it as an admin removal on someone else's tool and goes back to the board", async () => {
    const user = userEvent.setup()
    render(<RemoveListingButton tool={asAdmin} />)
    await user.click(screen.getByRole('button', { name: 'Remove listing' }))

    const dialog = screen.getByRole('dialog', { name: 'Remove Cordless drill?' })
    expect(dialog).toHaveTextContent(/as an admin/i)
    expect(dialog).toHaveTextContent(/Alice Neighbor/)
    await user.click(within(dialog).getByRole('button', { name: 'Remove listing' }))

    expect(mocks.remove).toHaveBeenCalledWith({ toolId: asAdmin._id })
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith('Cordless drill was removed.'))
    expect(mocks.push).toHaveBeenCalledWith('/tools')
    expect(posthog.capture).toHaveBeenCalledWith('listing_removed', { actor_role: 'admin' })
  })

  it('disables the confirm button while it works', async () => {
    const user = userEvent.setup()
    let finish!: () => void
    mocks.remove.mockReturnValue(new Promise<null>((resolve) => (finish = () => resolve(null))))
    render(<RemoveListingButton tool={mine} />)
    await user.click(screen.getByRole('button', { name: 'Delete listing' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete listing' }))

    expect(within(screen.getByRole('dialog')).getByRole('button', { name: /deleting/i })).toBeDisabled()
    finish()
    await waitFor(() => expect(mocks.push).toHaveBeenCalled())
  })

  it('shows why it failed, e.g. the tool is on loan, and stays put', async () => {
    const user = userEvent.setup()
    mocks.remove.mockRejectedValue(
      new ConvexError({ code: 'conflict', message: 'this tool is on loan; mark it returned first' }),
    )
    render(<RemoveListingButton tool={mine} />)
    await user.click(screen.getByRole('button', { name: 'Delete listing' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete listing' }))

    await waitFor(() =>
      expect(mocks.toast.error).toHaveBeenCalledWith('This tool is on loan; mark it returned first'),
    )
    expect(posthog.capture).not.toHaveBeenCalled()
    expect(mocks.toast.success).not.toHaveBeenCalled()
    expect(mocks.push).not.toHaveBeenCalled()
  })

  it('reports the start before calling the mutation, and no failure on success', async () => {
    const user = userEvent.setup()
    const calls: string[] = []
    const onRemoveStart = vi.fn(() => calls.push('start'))
    const onRemoveFailed = vi.fn(() => calls.push('failed'))
    mocks.remove.mockImplementation(async () => {
      calls.push('mutate')
      return null
    })
    render(<RemoveListingButton tool={mine} onRemoveStart={onRemoveStart} onRemoveFailed={onRemoveFailed} />)
    await user.click(screen.getByRole('button', { name: 'Delete listing' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete listing' }))

    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/listings'))
    expect(calls).toEqual(['start', 'mutate'])
    expect(onRemoveStart).toHaveBeenCalledTimes(1)
    expect(onRemoveFailed).not.toHaveBeenCalled()
  })

  it('reports a failure after the start when the mutation throws', async () => {
    const user = userEvent.setup()
    const calls: string[] = []
    mocks.remove.mockImplementation(async () => {
      calls.push('mutate')
      throw new ConvexError({ code: 'conflict', message: 'this tool is on loan; mark it returned first' })
    })
    render(
      <RemoveListingButton
        tool={mine}
        onRemoveStart={() => calls.push('start')}
        onRemoveFailed={() => calls.push('failed')}
      />,
    )
    await user.click(screen.getByRole('button', { name: 'Delete listing' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete listing' }))

    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalled())
    expect(calls).toEqual(['start', 'mutate', 'failed'])
    expect(mocks.push).not.toHaveBeenCalled()
  })
})
