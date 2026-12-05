import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ConvexError } from 'convex/values'
import { addDays, todayIso } from '../../dates'
import { drillDetail, loanId } from './fixtures'

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  request: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock('convex/react', async () => {
  const { getFunctionName } = await import('convex/server')
  return {
    useConvexAuth: () => ({ isLoading: false, isAuthenticated: true }),
    useQuery: (ref: Parameters<typeof getFunctionName>[0], args: unknown) =>
      mocks.query(getFunctionName(ref), args),
    useMutation: (ref: Parameters<typeof getFunctionName>[0]) => {
      if (getFunctionName(ref) !== 'loans:request') throw new Error('unexpected mutation')
      return mocks.request
    },
  }
})
vi.mock('sonner', () => ({ toast: mocks.toast }))

import { ToolDetailView } from '../ToolDetailView'

const today = todayIso()

beforeEach(() => {
  vi.clearAllMocks()
  mocks.query.mockReset()
})

function fillDates(start: string, end: string) {
  fireEvent.change(screen.getByLabelText(/^from/i), { target: { value: start } })
  fireEvent.change(screen.getByLabelText(/^until/i), { target: { value: end } })
}

describe('ToolDetailView', () => {
  it('reads the tool by id', () => {
    mocks.query.mockReturnValue(undefined)
    render(<ToolDetailView toolId={drillDetail._id} />)
    expect(mocks.query).toHaveBeenCalledWith('tools:get', { toolId: drillDetail._id })
    expect(screen.getByTestId('tool-detail-skeleton')).toBeInTheDocument()
  })

  it('shows a friendly message when the tool does not exist', () => {
    mocks.query.mockReturnValue(null)
    render(<ToolDetailView toolId={drillDetail._id} />)
    expect(screen.getByRole('heading', { name: /tool not found/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /back to the board/i })).toHaveAttribute('href', '/tools')
  })

  it('shows the tool, its owner and availability', () => {
    mocks.query.mockReturnValue(drillDetail)
    render(<ToolDetailView toolId={drillDetail._id} />)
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
    render(<ToolDetailView toolId={drillDetail._id} />)
    expect(screen.getByText(/this is your listing/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /incoming requests/i })).toHaveAttribute('href', '/incoming')
    expect(screen.queryByRole('button', { name: /request to borrow/i })).not.toBeInTheDocument()
  })

  it('shows my pending request instead of the form', () => {
    mocks.query.mockReturnValue({
      ...drillDetail,
      myPendingRequest: { _id: loanId(1), startDate: '2027-03-04', endDate: '2027-03-08' },
    })
    render(<ToolDetailView toolId={drillDetail._id} />)
    expect(screen.getByText(/your request is pending/i)).toBeInTheDocument()
    expect(screen.getByText('Mar 4 – Mar 8, 2027')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /my requests/i })).toHaveAttribute('href', '/requests')
    expect(screen.queryByRole('button', { name: /request to borrow/i })).not.toBeInTheDocument()
  })

  it('mentions that a tool on loan can still be requested for later', () => {
    mocks.query.mockReturnValue({ ...drillDetail, availability: 'on_loan' })
    render(<ToolDetailView toolId={drillDetail._id} />)
    expect(screen.getByText('On loan')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /request to borrow/i })).toBeInTheDocument()
  })
})

describe('borrow form', () => {
  beforeEach(() => mocks.query.mockReturnValue(drillDetail))

  it('starts on today', () => {
    render(<ToolDetailView toolId={drillDetail._id} />)
    expect(screen.getByLabelText(/^from/i)).toHaveValue(today)
    expect(screen.getByLabelText(/^from/i)).toHaveAttribute('min', today)
  })

  it('rejects an end date before the start date', async () => {
    const user = userEvent.setup()
    render(<ToolDetailView toolId={drillDetail._id} />)
    fillDates(addDays(today, 3), addDays(today, 1))
    await user.click(screen.getByRole('button', { name: /request to borrow/i }))
    expect(screen.getByRole('alert')).toHaveTextContent(/before the start date/i)
    expect(mocks.request).not.toHaveBeenCalled()
  })

  it('rejects a start date in the past', async () => {
    const user = userEvent.setup()
    render(<ToolDetailView toolId={drillDetail._id} />)
    fillDates(addDays(today, -1), addDays(today, 1))
    await user.click(screen.getByRole('button', { name: /request to borrow/i }))
    expect(screen.getByRole('alert')).toHaveTextContent(/past/i)
    expect(mocks.request).not.toHaveBeenCalled()
  })

  it('rejects loans longer than 30 days', async () => {
    const user = userEvent.setup()
    render(<ToolDetailView toolId={drillDetail._id} />)
    fillDates(today, addDays(today, 30))
    await user.click(screen.getByRole('button', { name: /request to borrow/i }))
    expect(screen.getByRole('alert')).toHaveTextContent(/30 days/)
    expect(mocks.request).not.toHaveBeenCalled()
  })

  it('sends the request and confirms it', async () => {
    const user = userEvent.setup()
    mocks.request.mockResolvedValue(loanId(9))
    render(<ToolDetailView toolId={drillDetail._id} />)
    const start = addDays(today, 2)
    const end = addDays(today, 4)
    fillDates(start, end)
    await user.click(screen.getByRole('button', { name: /request to borrow/i }))

    expect(mocks.request).toHaveBeenCalledWith({ toolId: drillDetail._id, startDate: start, endDate: end })
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalled())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('disables the button while sending', async () => {
    const user = userEvent.setup()
    let finish!: () => void
    mocks.request.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)))
    render(<ToolDetailView toolId={drillDetail._id} />)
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
    render(<ToolDetailView toolId={drillDetail._id} />)
    await user.click(screen.getByRole('button', { name: /request to borrow/i }))
    await waitFor(() =>
      expect(mocks.toast.error).toHaveBeenCalledWith('You already have a pending request for this tool'),
    )
    expect(mocks.toast.success).not.toHaveBeenCalled()
  })
})
