import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { ConvexError } from 'convex/values'
import type { Id } from '@/convex/_generated/dataModel'
import type { ToolDetail } from '@/convex/tools'
import type { UploadState } from '@/lib/useUpload'
import { drillDetail } from './fixtures'

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  update: vi.fn(),
  push: vi.fn(),
  uploadImpl: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock('convex/react', async () => {
  const { getFunctionName } = await import('convex/server')
  return {
    useConvexAuth: () => ({ isLoading: false, isAuthenticated: true }),
    useQuery: (ref: Parameters<typeof getFunctionName>[0], args: unknown) =>
      mocks.query(getFunctionName(ref), args),
    useMutation: (ref: Parameters<typeof getFunctionName>[0]) => {
      if (getFunctionName(ref) !== 'tools:update') throw new Error('unexpected mutation')
      return mocks.update
    },
  }
})
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }))
vi.mock('sonner', () => ({ toast: mocks.toast }))

/** Behaves like the real hook: `uploadImpl` resolves to a storage id or rejects. */
function useFakeUpload(): UploadState {
  const [state, setState] = useState<Omit<UploadState, 'upload'>>({
    isUploading: false,
    storageId: null,
    publicUrl: null,
    error: null,
  })
  const upload = async (file: File) => {
    setState((s) => ({ ...s, isUploading: true, error: null }))
    try {
      const id = (await mocks.uploadImpl(file)) as Id<'_storage'>
      setState({ isUploading: false, storageId: id, publicUrl: `https://files.example/${id}`, error: null })
    } catch (err) {
      setState((s) => ({ ...s, isUploading: false, error: err as Error }))
    }
  }
  return { ...state, upload }
}
vi.mock('@/lib/useUpload', () => ({ useUpload: () => useFakeUpload() }))

const posthog = vi.hoisted(() => ({ capture: vi.fn() }))
vi.mock('posthog-js', () => ({ default: posthog }))

import { EditListing } from '../EditListing'

beforeAll(() => {
  // Radix Select needs these pointer/scroll APIs, which jsdom lacks.
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.setPointerCapture ??= () => {}
  Element.prototype.releasePointerCapture ??= () => {}
  Element.prototype.scrollIntoView ??= () => {}
})

const myDrill: ToolDetail = { ...drillDetail, isMine: true, canEdit: true, canRemove: true }
const toolPage = `/tools/${myDrill._id}`
const photo = new File(['img'], 'drill.jpg', { type: 'image/jpeg' })

beforeEach(() => {
  vi.clearAllMocks()
  mocks.query.mockReset()
  mocks.query.mockReturnValue(myDrill)
  mocks.update.mockResolvedValue(null)
})

const renderEdit = () => render(<EditListing toolId={myDrill._id} />)
const save = () => screen.getByRole('button', { name: /save changes/i })

describe('EditListing', () => {
  it('reads the tool and shows a skeleton while it loads', () => {
    mocks.query.mockReturnValue(undefined)
    renderEdit()
    expect(mocks.query).toHaveBeenCalledWith('tools:get', { toolId: myDrill._id })
    expect(screen.getByTestId('listing-form-skeleton')).toBeInTheDocument()
  })

  it('says so when the tool does not exist', () => {
    mocks.query.mockReturnValue(null)
    renderEdit()
    expect(screen.getByRole('heading', { name: /tool not found/i })).toBeInTheDocument()
  })

  it("explains that only the owner can edit, without a form, on someone else's tool", () => {
    mocks.query.mockReturnValue({ ...drillDetail, canRemove: true })
    renderEdit()
    expect(screen.getByText('Only the owner can edit this listing')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /back to the listing/i })).toHaveAttribute('href', toolPage)
    expect(screen.queryByRole('button', { name: /save changes/i })).not.toBeInTheDocument()
  })

  it('prefills the form from the tool and cancels back to its page', () => {
    renderEdit()
    expect(screen.getByLabelText(/^name/i)).toHaveValue('Cordless drill')
    expect(screen.getByLabelText(/description/i)).toHaveValue('Two batteries, charger included.')
    expect(screen.getByRole('combobox', { name: /category/i })).toHaveTextContent('Power tools')
    expect(screen.getByRole('combobox', { name: /condition/i })).toHaveTextContent('Good')
    expect(screen.getByText('32/280')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /cancel/i })).toHaveAttribute('href', toolPage)
  })

  it('shows the current photo with ways to remove or replace it', () => {
    renderEdit()
    expect(screen.getByRole('img', { name: /current photo/i })).toHaveAttribute('src', myDrill.imageUrl)
    expect(screen.getByRole('button', { name: /remove photo/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /replace photo/i })).toBeInTheDocument()
  })

  it('leaves a photo added elsewhere while the form was open alone', async () => {
    const user = userEvent.setup()
    mocks.query.mockReturnValue({ ...myDrill, imageUrl: null })
    const { rerender } = renderEdit()
    // Another tab adds a photo; the live query updates under the open form.
    mocks.query.mockReturnValue(myDrill)
    rerender(<EditListing toolId={myDrill._id} />)
    await user.click(save())

    await waitFor(() => expect(mocks.update).toHaveBeenCalled())
    expect(mocks.update.mock.calls[0][0]).not.toHaveProperty('imageId')
  })

  it('saves the edits without touching the photo, then returns to the tool page', async () => {
    const user = userEvent.setup()
    renderEdit()
    await user.clear(screen.getByLabelText(/^name/i))
    await user.type(screen.getByLabelText(/^name/i), ' Cordless drill, 18V ')
    await user.click(save())

    await waitFor(() =>
      expect(mocks.update).toHaveBeenCalledWith({
        toolId: myDrill._id,
        name: 'Cordless drill, 18V',
        category: 'power_tools',
        condition: 'good',
        description: 'Two batteries, charger included.',
      }),
    )
    expect(mocks.update.mock.calls[0][0]).not.toHaveProperty('imageId')
    expect(mocks.toast.success).toHaveBeenCalled()
    expect(mocks.push).toHaveBeenCalledWith(toolPage)
    expect(posthog.capture).toHaveBeenCalledWith('listing_updated', {
      category: 'power_tools',
      condition: 'good',
      photo_change: 'unchanged',
    })
  })

  it('sends imageId: null when the photo is removed', async () => {
    const user = userEvent.setup()
    renderEdit()
    await user.click(screen.getByRole('button', { name: /remove photo/i }))
    expect(screen.queryByRole('img', { name: /current photo/i })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /add a photo/i })).toBeInTheDocument()

    await user.click(save())
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ imageId: null })))
    await waitFor(() =>
      expect(posthog.capture).toHaveBeenCalledWith('listing_updated', expect.objectContaining({ photo_change: 'removed' })),
    )
  })

  it('uploads a replacement and sends its storage id', async () => {
    const user = userEvent.setup()
    mocks.uploadImpl.mockResolvedValue('kg2new')
    renderEdit()
    await user.upload(screen.getByLabelText(/photo/i), photo)
    expect(await screen.findByRole('img', { name: /photo preview/i })).toHaveAttribute(
      'src',
      'https://files.example/kg2new',
    )
    expect(screen.queryByRole('img', { name: /current photo/i })).not.toBeInTheDocument()

    await user.click(save())
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ imageId: 'kg2new' })))
    await waitFor(() =>
      expect(posthog.capture).toHaveBeenCalledWith('listing_updated', expect.objectContaining({ photo_change: 'replaced' })),
    )
  })

  it('keeps the current photo when a replacement fails to upload', async () => {
    const user = userEvent.setup()
    mocks.uploadImpl.mockRejectedValue(new Error('upload failed: 500'))
    renderEdit()
    await user.upload(screen.getByLabelText(/photo/i), photo)
    expect(await screen.findByText(/couldn.t upload that photo/i)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /current photo/i })).toBeInTheDocument()

    await user.click(save())
    await waitFor(() => expect(mocks.update).toHaveBeenCalled())
    expect(mocks.update.mock.calls[0][0]).not.toHaveProperty('imageId')
  })

  it('adds a photo to a tool that had none', async () => {
    const user = userEvent.setup()
    mocks.query.mockReturnValue({ ...myDrill, imageUrl: null })
    mocks.uploadImpl.mockResolvedValue('kg2first')
    renderEdit()
    expect(screen.queryByRole('img', { name: /current photo/i })).not.toBeInTheDocument()
    await user.upload(screen.getByLabelText(/photo/i), photo)
    await screen.findByRole('img', { name: /photo preview/i })

    await user.click(save())
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ imageId: 'kg2first' })))
  })

  it('validates like the new-listing form', async () => {
    const user = userEvent.setup()
    renderEdit()
    await user.clear(screen.getByLabelText(/^name/i))
    await user.click(save())
    expect(await screen.findByText('Give your tool a name.')).toBeInTheDocument()
    expect(mocks.update).not.toHaveBeenCalled()
  })

  it('keeps the form and shows a toast when saving fails', async () => {
    const user = userEvent.setup()
    mocks.update.mockRejectedValue(new ConvexError({ code: 'forbidden', message: 'only the owner can edit this listing' }))
    renderEdit()
    await user.click(save())
    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith('Only the owner can edit this listing'))
    expect(mocks.push).not.toHaveBeenCalled()
    expect(posthog.capture).not.toHaveBeenCalled()
  })
})
