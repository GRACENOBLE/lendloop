import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ConvexError } from 'convex/values'
import { withNuqsTestingAdapter, type UrlUpdateEvent } from 'nuqs/adapters/testing'
import { addDays, formatDateRange, todayIso } from '../../dates'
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

const posthog = vi.hoisted(() => ({ capture: vi.fn() }))
vi.mock('posthog-js', () => ({ default: posthog }))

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

/** A day of the month on show (not one spilling over from the next), if it's there. */
const dayButton = (iso: string) =>
  document.querySelector<HTMLButtonElement>(`[data-day="${iso}"]:not([data-outside]) button`)

/** Pages the calendar forward to `iso`'s month and returns that day's button. */
async function showDay(user: User, iso: string) {
  for (let i = 0; i < 3 && !dayButton(iso); i++) {
    await user.click(screen.getByRole('button', { name: /next month/i }))
  }
  return dayButton(iso)!
}

async function pickDay(user: User, iso: string) {
  await user.click(await showDay(user, iso))
}

const summary = () => screen.getByTestId('borrow-summary')
const send = (user: User) => user.click(screen.getByRole('button', { name: /request to borrow/i }))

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
    expect(screen.getByRole('link', { name: 'Back to tools' })).toHaveAttribute('href', '/tools')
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

  it('links back to Tools on phones only: from md up the sidebar always shows it', () => {
    mocks.query.mockReturnValue(drillDetail)
    renderView()
    const back = screen.getByRole('link', { name: 'Tools' })
    expect(back).toHaveAttribute('href', '/tools')
    expect(back).toHaveClass('md:hidden')
  })

  it('puts the name, the lender and the description under the photo, not beside it, to save height', () => {
    mocks.query.mockReturnValue(drillDetail)
    renderView()
    const column = screen.getByRole('img', { name: 'Cordless drill' }).closest('[data-part="photo-column"]')!
    expect(column).toContainElement(screen.getByRole('heading', { name: 'Cordless drill' }))
    expect(column).toContainElement(screen.getByText('Lent by Alice Neighbor'))
    const description = screen.getByText('Two batteries, charger included.')
    expect(column).toContainElement(description)
    // Under the title, not above it.
    expect(screen.getByRole('heading', { name: 'Cordless drill' }).compareDocumentPosition(description)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
    expect(column).not.toContainElement(screen.getByRole('button', { name: /request to borrow/i }))
  })

  it('keeps the photo column in place on wide screens while the form beside it scrolls', () => {
    mocks.query.mockReturnValue(drillDetail)
    renderView()
    const column = screen.getByRole('img', { name: 'Cordless drill' }).closest('[data-part="photo-column"]')!
    expect(column).toHaveClass('self-start', 'lg:sticky', 'lg:top-2')
  })

  it('lists availability first among the properties, instead of as a badge over the name', () => {
    mocks.query.mockReturnValue({ ...drillDetail, availability: 'on_loan' })
    const { container } = render(<ToolDetailView toolId={drillDetail._id} />, {
      wrapper: withNuqsTestingAdapter({}),
    })
    const terms = [...container.querySelectorAll('dl dt')].map((dt) => dt.textContent)
    expect(terms).toEqual(['Availability', 'Category', 'Condition'])
    expect(container.querySelector('dl dd')).toHaveTextContent('On loan')
    // A block, so the dot doesn't make this value sit lower than the others.
    expect(container.querySelector('dl dd > span')).toHaveClass('flex')
    expect(screen.getAllByText('On loan')).toHaveLength(1)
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

  it.each([
    ['my pending request', { myPendingRequest: { _id: loanId(1), startDate: '2027-03-04', endDate: '2027-03-08' } }, /your request is pending/i],
    ['my own listing', { isMine: true }, /this is your listing/i],
  ])('shows the note for %s on a muted panel with no outline, like the borrow form', (_, overrides, title) => {
    mocks.query.mockReturnValue({ ...drillDetail, ...overrides })
    renderView()
    const note = screen.getByText(title).closest('[data-part="note"]')!
    expect(note).toHaveClass('bg-muted')
    expect(note.className).not.toMatch(/\bborder\b|bg-card/)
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

  it('shows a range calendar right in the muted panel, with no outline and nothing to open', () => {
    renderView()
    const form = screen.getByRole('form', { name: /ask to borrow it/i })
    expect(form).toHaveClass('bg-muted')
    expect(form.className).not.toMatch(/\bborder\b|bg-card/)
    expect(within(form).getByRole('grid')).toBeInTheDocument()
    expect(within(form).queryByRole('button', { expanded: false })).not.toBeInTheDocument()
    expect(dayButton(today)).toBeEnabled()
  })

  it('stretches the calendar across its card, keeping the rows a cell tall', () => {
    renderView()
    const calendar = screen.getByRole('grid').closest('[data-slot="calendar"]')!
    expect(calendar).toHaveClass('w-full!')
    expect(calendar.parentElement).not.toHaveClass('justify-center')
    expect(calendar.className).toContain('[&_button[data-day]]:aspect-auto')
    expect(calendar.className).toContain('[&_td[data-day]]:aspect-auto')
  })

  it('gives the 30-day cap in brackets after the hint', () => {
    renderView()
    expect(screen.getByText('Pick the first and last day (up to 30 days).')).toBeInTheDocument()
  })

  it('starts with nothing picked, and says what to do', async () => {
    const user = userEvent.setup()
    renderView()
    expect(summary()).toHaveTextContent('No dates picked yet.')
    await send(user)
    expect(screen.getByRole('alert')).toHaveTextContent(/choose a start date/i)
    expect(mocks.request).not.toHaveBeenCalled()
  })

  it("can't start in the past, nor page back before this month", () => {
    renderView()
    const yesterday = document.querySelector<HTMLButtonElement>(`[data-day="${addDays(today, -1)}"] button`)
    if (yesterday) expect(yesterday).toBeDisabled()
    expect(screen.getByRole('button', { name: /previous month/i })).toHaveAttribute('aria-disabled', 'true')
  })

  it('sends the first and last day picked, counting both in the summary', async () => {
    const user = userEvent.setup()
    mocks.request.mockResolvedValue(loanId(9))
    renderView()
    const start = addDays(today, 2)
    const end = addDays(today, 6)
    await pickDay(user, start)
    await pickDay(user, end)
    expect(summary()).toHaveTextContent(formatDateRange(start, end))
    expect(summary()).toHaveTextContent('5 days')
    await send(user)

    expect(mocks.request).toHaveBeenCalledWith({ toolId: drillDetail._id, startDate: start, endDate: end })
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalled())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(posthog.capture).toHaveBeenCalledWith('loan_requested', { loan_days: 5, requested_while_on_loan: false })
  })

  it('records a request for a tool on loan as such in analytics', async () => {
    const user = userEvent.setup()
    mocks.query.mockReturnValue({ ...drillDetail, availability: 'on_loan' })
    mocks.request.mockResolvedValue(loanId(9))
    renderView()
    await pickDay(user, addDays(today, 1))
    await send(user)
    await waitFor(() =>
      expect(posthog.capture).toHaveBeenCalledWith('loan_requested', { loan_days: 1, requested_while_on_loan: true }),
    )
  })

  it('takes a single picked day as a one-day loan', async () => {
    const user = userEvent.setup()
    mocks.request.mockResolvedValue(loanId(9))
    renderView()
    const day = addDays(today, 1)
    await pickDay(user, day)
    expect(summary()).toHaveTextContent(formatDateRange(day, day))
    expect(summary()).toHaveTextContent('1 day')
    await send(user)
    expect(mocks.request).toHaveBeenCalledWith({ toolId: drillDetail._id, startDate: day, endDate: day })
  })

  it('caps the end at 30 days from the start, counting both, by disabling the days past it', async () => {
    const user = userEvent.setup()
    renderView()
    const start = addDays(today, 3)
    await pickDay(user, start)
    expect(await showDay(user, addDays(start, 29))).toBeEnabled()
    expect(await showDay(user, addDays(start, 30))).toBeDisabled()
  })

  it('starts a new range on the next click once one is complete, lifting the cap', async () => {
    const user = userEvent.setup()
    renderView()
    await pickDay(user, addDays(today, 1))
    await pickDay(user, addDays(today, 3))
    const later = addDays(today, 40)
    await pickDay(user, later)
    expect(summary()).toHaveTextContent(formatDateRange(later, later))
  })

  it('still checks the dates on sending: a page left open past midnight starts in the past', async () => {
    const user = userEvent.setup()
    renderView()
    await pickDay(user, today)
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

  it('disables the button while sending', async () => {
    const user = userEvent.setup()
    let finish!: () => void
    mocks.request.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)))
    renderView()
    await pickDay(user, today)
    await send(user)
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
    await pickDay(user, today)
    await send(user)
    await waitFor(() =>
      expect(mocks.toast.error).toHaveBeenCalledWith('You already have a pending request for this tool'),
    )
    expect(mocks.toast.success).not.toHaveBeenCalled()
    expect(posthog.capture).not.toHaveBeenCalled()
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
