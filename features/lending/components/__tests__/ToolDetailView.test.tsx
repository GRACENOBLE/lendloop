import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ConvexError } from 'convex/values'
import { withNuqsTestingAdapter, type UrlUpdateEvent } from 'nuqs/adapters/testing'
import { addDays, formatDate, todayIso } from '../../dates'
import { drillDetail, loanId } from './fixtures'

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  request: vi.fn(),
  addBookmark: vi.fn(),
  removeTool: vi.fn(),
  push: vi.fn(),
  auth: { isLoading: false, isAuthenticated: true },
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock('convex/react', async () => {
  const { getFunctionName } = await import('convex/server')
  return {
    useConvexAuth: () => mocks.auth,
    useQuery: (ref: Parameters<typeof getFunctionName>[0], args: unknown) =>
      mocks.query(getFunctionName(ref), args),
    useMutation: (ref: Parameters<typeof getFunctionName>[0]) => {
      const name = getFunctionName(ref)
      if (name === 'loans:request') return mocks.request
      if (name === 'bookmarks:add') return mocks.addBookmark
      if (name === 'tools:remove') return mocks.removeTool
      throw new Error(`unexpected mutation ${name}`)
    },
  }
})
vi.mock('sonner', () => ({ toast: mocks.toast }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }))
vi.mock('../BookmarkButton', () => ({
  BookmarkButton: ({ toolName }: { toolName: string }) => <button type="button">Save {toolName}</button>,
}))

import { ToolDetailView } from '../ToolDetailView'

const today = todayIso()

beforeEach(() => {
  vi.clearAllMocks()
  mocks.query.mockReset()
  mocks.auth = { isLoading: false, isAuthenticated: true }
  mocks.addBookmark.mockResolvedValue(null)
})

function renderView(searchParams = '') {
  const onUrlUpdate = vi.fn<(event: UrlUpdateEvent) => void>()
  const view = <ToolDetailView toolId={drillDetail._id} />
  const { rerender } = render(view, {
    wrapper: withNuqsTestingAdapter({ searchParams, onUrlUpdate }),
  })
  return { onUrlUpdate, rerender: () => rerender(view) }
}

type User = ReturnType<typeof userEvent.setup>

/** A day in the open calendar (not one spilling over from the next month), if it's showing. */
const dayButton = (iso: string) =>
  document.querySelector<HTMLButtonElement>(`[data-day="${iso}"]:not([data-outside]) button`)

/** Opens the date picker labelled `label`, pages forward to `iso`'s month, and picks it. */
async function pickDate(user: User, label: RegExp, iso: string) {
  await user.click(screen.getByLabelText(label))
  for (let i = 0; i < 3 && !dayButton(iso); i++) {
    await user.click(screen.getByRole('button', { name: /next month/i }))
  }
  await user.click(dayButton(iso)!)
}

async function openCalendarAt(user: User, label: RegExp, iso: string) {
  await user.click(screen.getByLabelText(label))
  for (let i = 0; i < 3 && !dayButton(iso); i++) {
    await user.click(screen.getByRole('button', { name: /next month/i }))
  }
  return dayButton(iso)!
}

describe('ToolDetailView', () => {
  it('reads the tool by id', () => {
    mocks.query.mockReturnValue(undefined)
    renderView()
    expect(mocks.query).toHaveBeenCalledWith('tools:get', { toolId: drillDetail._id })
    expect(screen.getByTestId('tool-detail-skeleton')).toBeInTheDocument()
  })

  it('shows a friendly message when the tool does not exist', () => {
    mocks.query.mockReturnValue(null)
    renderView()
    expect(screen.getByRole('heading', { name: /tool not found/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /back to the board/i })).toHaveAttribute('href', '/tools')
  })

  it('shows the tool, its owner and availability', () => {
    mocks.query.mockReturnValue(drillDetail)
    renderView()
    expect(screen.getByRole('heading', { name: 'Cordless drill' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Cordless drill' })).toHaveAttribute('src', drillDetail.imageUrl)
    expect(screen.getByText('Power tools')).toBeInTheDocument()
    expect(screen.getByText('Good')).toBeInTheDocument()
    expect(screen.getByText('Two batteries, charger included.')).toBeInTheDocument()
    expect(screen.getByText('Lent by Alice Neighbor')).toBeInTheDocument()
    expect(screen.getByText('Available')).toBeInTheDocument()
  })

  it('tells the owner it is their listing instead of offering the form', () => {
    mocks.query.mockReturnValue({ ...drillDetail, isMine: true })
    renderView()
    expect(screen.getByText(/this is your listing/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /incoming requests/i })).toHaveAttribute('href', '/incoming')
    expect(screen.queryByRole('button', { name: /request to borrow/i })).not.toBeInTheDocument()
  })

  it('shows my pending request instead of the form', () => {
    mocks.query.mockReturnValue({
      ...drillDetail,
      myPendingRequest: { _id: loanId(1), startDate: '2027-03-04', endDate: '2027-03-08' },
    })
    renderView()
    expect(screen.getByText(/your request is pending/i)).toBeInTheDocument()
    expect(screen.getByText('Mar 4 – Mar 8, 2027')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /my requests/i })).toHaveAttribute('href', '/requests')
    expect(screen.queryByRole('button', { name: /request to borrow/i })).not.toBeInTheDocument()
  })

  it('mentions that a tool on loan can still be requested for later', () => {
    mocks.query.mockReturnValue({ ...drillDetail, availability: 'on_loan' })
    renderView()
    expect(screen.getByText('On loan')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /request to borrow/i })).toBeInTheDocument()
  })
})

describe('ToolDetailView permissions', () => {
  it('shows the Trusted lender mark beside the owner when an admin vouched for them', () => {
    mocks.query.mockReturnValue({ ...drillDetail, ownerTrusted: true })
    renderView()
    expect(screen.getByText('Lent by Alice Neighbor')).toBeInTheDocument()
    expect(screen.getByText('Trusted lender')).toBeInTheDocument()
  })

  it('has no Trusted lender mark otherwise', () => {
    mocks.query.mockReturnValue(drillDetail)
    renderView()
    expect(screen.queryByText('Trusted lender')).not.toBeInTheDocument()
  })

  it('offers no edit or remove actions without canEdit or canRemove', () => {
    mocks.query.mockReturnValue(drillDetail)
    renderView()
    expect(screen.queryByRole('link', { name: /edit listing/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /(delete|remove) listing/i })).not.toBeInTheDocument()
  })

  it('lets the owner edit or delete the listing (canEdit)', () => {
    mocks.query.mockReturnValue({ ...drillDetail, isMine: true, canEdit: true, canRemove: true })
    renderView()
    expect(screen.getByRole('link', { name: /edit listing/i })).toHaveAttribute(
      'href',
      `/listings/${drillDetail._id}/edit`,
    )
    expect(screen.getByRole('button', { name: 'Delete listing' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remove listing' })).not.toBeInTheDocument()
  })

  it("gives an admin a remove button beside the borrow form on someone else's tool (canRemove, not canEdit)", () => {
    mocks.query.mockReturnValue({ ...drillDetail, canRemove: true })
    renderView()
    expect(screen.getByRole('button', { name: 'Remove listing' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /request to borrow/i })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /edit listing/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete listing' })).not.toBeInTheDocument()
  })
})

describe('ToolDetailView after removing the listing', () => {
  const mine = { ...drillDetail, isMine: true, canEdit: true, canRemove: true }

  /** Deletes the listing with a `tools.remove` that settles only when the test says so. */
  async function startDeleting() {
    const user = userEvent.setup()
    const settle: { resolve: (value: null) => void; reject: (err: unknown) => void } = {
      resolve: () => undefined,
      reject: () => undefined,
    }
    mocks.removeTool.mockReturnValue(
      new Promise<null>((resolve, reject) => Object.assign(settle, { resolve, reject })),
    )
    mocks.query.mockReturnValue(mine)
    const { rerender } = renderView()
    await user.click(screen.getByRole('button', { name: 'Delete listing' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete listing' }))
    expect(mocks.removeTool).toHaveBeenCalledWith({ toolId: mine._id })
    return { settle, rerender }
  }

  it('shows the skeleton, not "Tool not found", while it navigates away', async () => {
    const { settle, rerender } = await startDeleting()

    // Convex drops the tool from the query before the mutation's promise resolves.
    mocks.query.mockReturnValue(null)
    rerender()
    expect(screen.getByTestId('tool-detail-skeleton')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /tool not found/i })).not.toBeInTheDocument()

    await act(async () => settle.resolve(null))
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/listings'))
    expect(screen.queryByRole('heading', { name: /tool not found/i })).not.toBeInTheDocument()
  })

  it('shows "Tool not found" if the tool is gone but the removal failed', async () => {
    const { settle, rerender } = await startDeleting()

    mocks.query.mockReturnValue(null)
    rerender()
    await act(async () => settle.reject(new ConvexError({ code: 'not_found', message: 'tool not found' })))

    expect(await screen.findByRole('heading', { name: /tool not found/i })).toBeInTheDocument()
    expect(mocks.push).not.toHaveBeenCalled()
  })
})

describe('borrow form', () => {
  beforeEach(() => mocks.query.mockReturnValue(drillDetail))

  it('sits on a muted panel with no outline, its date pickers white on it', () => {
    renderView()
    const form = screen.getByRole('button', { name: /request to borrow/i }).closest('form')!
    expect(form).toHaveClass('bg-muted')
    expect(form.className).not.toMatch(/\bborder\b|bg-card/)
    for (const field of [screen.getByLabelText(/^from/i), screen.getByLabelText(/^until/i)]) {
      expect(field.tagName).toBe('BUTTON')
      expect(field).toHaveClass('border-transparent', 'bg-background', 'dark:bg-background', 'aria-expanded:bg-background')
    }
  })

  it('starts on today', () => {
    renderView()
    expect(screen.getByLabelText(/^from/i)).toHaveTextContent(formatDate(today))
    expect(screen.getByLabelText(/^until/i)).toHaveTextContent(formatDate(today))
  })

  it("can't start in the past", async () => {
    const user = userEvent.setup()
    renderView()
    expect(await openCalendarAt(user, /^from/i, today)).toBeEnabled()
    // Yesterday may be in last month's grid, spilling over; either way it can't be picked.
    const yesterday = document.querySelector<HTMLButtonElement>(`[data-day="${addDays(today, -1)}"] button`)
    if (yesterday) expect(yesterday).toBeDisabled()
  })

  it('offers end dates from the start up to 30 days, counting both ends', async () => {
    const user = userEvent.setup()
    renderView()
    const start = addDays(today, 3)
    await pickDate(user, /^from/i, start)
    // Any day in the grid, a neighbouring month's included.
    const anyDay = (iso: string) => document.querySelector<HTMLButtonElement>(`[data-day="${iso}"] button`)

    expect(await openCalendarAt(user, /^until/i, start)).toBeEnabled()
    if (anyDay(addDays(start, -1))) expect(anyDay(addDays(start, -1))).toBeDisabled()
    await user.keyboard('{Escape}')

    expect(await openCalendarAt(user, /^until/i, addDays(start, 30))).toBeDisabled()
    if (anyDay(addDays(start, 29))) expect(anyDay(addDays(start, 29))).toBeEnabled()
  })

  it('moves the end along when the start moves past it', async () => {
    const user = userEvent.setup()
    renderView()
    await pickDate(user, /^until/i, addDays(today, 2))
    await pickDate(user, /^from/i, addDays(today, 5))
    expect(screen.getByLabelText(/^until/i)).toHaveTextContent(formatDate(addDays(today, 5)))
  })

  it('pulls the end in when the start moves back more than 30 days before it', async () => {
    const user = userEvent.setup()
    renderView()
    await pickDate(user, /^from/i, addDays(today, 10))
    await pickDate(user, /^until/i, addDays(today, 39))
    await pickDate(user, /^from/i, addDays(today, 1))
    expect(screen.getByLabelText(/^until/i)).toHaveTextContent(formatDate(addDays(today, 30)))
  })

  it('still checks the dates on sending: a page left open past midnight starts in the past', async () => {
    renderView()
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(new Date(Date.now() + 86_400_000))
      fireEvent.click(screen.getByRole('button', { name: /request to borrow/i }))
      expect(screen.getByRole('alert')).toHaveTextContent(/past/i)
      expect(mocks.request).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('sends the request and confirms it', async () => {
    const user = userEvent.setup()
    mocks.request.mockResolvedValue(loanId(9))
    renderView()
    const start = addDays(today, 2)
    const end = addDays(today, 4)
    await pickDate(user, /^from/i, start)
    await pickDate(user, /^until/i, end)
    await user.click(screen.getByRole('button', { name: /request to borrow/i }))

    expect(mocks.request).toHaveBeenCalledWith({ toolId: drillDetail._id, startDate: start, endDate: end })
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalled())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('disables the button while sending', async () => {
    const user = userEvent.setup()
    let finish!: () => void
    mocks.request.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)))
    renderView()
    await user.click(screen.getByRole('button', { name: /request to borrow/i }))
    expect(screen.getByRole('button', { name: /sending/i })).toBeDisabled()
    finish()
    await waitFor(() => expect(screen.getByRole('button', { name: /request to borrow/i })).toBeEnabled())
  })

  it('shows the server error in a toast', async () => {
    const user = userEvent.setup()
    mocks.request.mockRejectedValue(
      new ConvexError({ code: 'conflict', message: 'you already have a pending request for this tool' }),
    )
    renderView()
    await user.click(screen.getByRole('button', { name: /request to borrow/i }))
    await waitFor(() =>
      expect(mocks.toast.error).toHaveBeenCalledWith('You already have a pending request for this tool'),
    )
    expect(mocks.toast.success).not.toHaveBeenCalled()
  })

  it("has a bookmark button for someone else's tool", () => {
    mocks.query.mockReturnValue(drillDetail)
    renderView()
    expect(screen.getByRole('button', { name: 'Save Cordless drill' })).toBeInTheDocument()
  })

  it('has no bookmark button on my own listing', () => {
    mocks.query.mockReturnValue({ ...drillDetail, isMine: true })
    renderView()
    expect(screen.queryByRole('button', { name: /^bookmark/i })).not.toBeInTheDocument()
  })

  it('bookmarks the tool after sign-in (?bookmark=1), once, then drops the parameter', async () => {
    mocks.query.mockReturnValue(drillDetail)
    const { onUrlUpdate } = renderView('?bookmark=1')

    await waitFor(() => expect(mocks.addBookmark).toHaveBeenCalledWith({ toolId: drillDetail._id }))
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith('Saved Cordless drill'))
    await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled())
    expect(onUrlUpdate.mock.calls.at(-1)?.[0].queryString).toBe('')
    expect(mocks.addBookmark).toHaveBeenCalledTimes(1)
  })

  it('waits for Convex to see the sign-in before bookmarking', () => {
    mocks.auth = { isLoading: true, isAuthenticated: false }
    mocks.query.mockReturnValue(undefined)
    renderView('?bookmark=1')
    expect(mocks.addBookmark).not.toHaveBeenCalled()
  })

  it('does not bookmark without the parameter', () => {
    mocks.query.mockReturnValue(drillDetail)
    renderView()
    expect(mocks.addBookmark).not.toHaveBeenCalled()
  })
})
