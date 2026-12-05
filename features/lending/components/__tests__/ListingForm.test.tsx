import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { useState } from 'react'
import { ConvexError } from 'convex/values'
import type { Id } from '@/convex/_generated/dataModel'
import type { UploadState } from '@/lib/useUpload'
import { drillDetail, toolId } from './fixtures'

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  push: vi.fn(),
  uploadImpl: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock('convex/react', async () => {
  const { getFunctionName } = await import('convex/server')
  return {
    useMutation: (ref: Parameters<typeof getFunctionName>[0]) => {
      const name = getFunctionName(ref)
      if (name === 'tools:create') return mocks.create
      if (name === 'tools:update') return mocks.update
      throw new Error(`unexpected mutation ${name}`)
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

import { ListingForm } from '../ListingForm'

beforeAll(() => {
  // Radix Select needs these pointer/scroll APIs, which jsdom lacks.
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.setPointerCapture ??= () => {}
  Element.prototype.releasePointerCapture ??= () => {}
  Element.prototype.scrollIntoView ??= () => {}
})

beforeEach(() => {
  vi.clearAllMocks()
  mocks.create.mockResolvedValue(toolId(7))
  mocks.update.mockResolvedValue(null)
})

async function choose(user: UserEvent, field: RegExp, option: string) {
  await user.click(screen.getByRole('combobox', { name: field }))
  await user.click(await screen.findByRole('option', { name: option }))
}

async function fillRequired(user: UserEvent) {
  await user.type(screen.getByLabelText(/^name/i), '  Hedge trimmer ')
  await choose(user, /category/i, 'Garden')
  await choose(user, /condition/i, 'Like new')
  await user.type(screen.getByLabelText(/description/i), 'Electric, 50 cm blade.')
}

const photo = new File(['img'], 'trimmer.jpg', { type: 'image/jpeg' })

describe('ListingForm', () => {
  it('explains what is missing', async () => {
    const user = userEvent.setup()
    render(<ListingForm />)
    await user.click(screen.getByRole('button', { name: /list tool/i }))

    expect(await screen.findByText('Give your tool a name.')).toBeInTheDocument()
    expect(screen.getByText('Choose a category.')).toBeInTheDocument()
    expect(screen.getByText('Choose a condition.')).toBeInTheDocument()
    expect(screen.getByText('Add a short description.')).toBeInTheDocument()
    expect(mocks.create).not.toHaveBeenCalled()
  })

  it('counts description characters as you type', async () => {
    const user = userEvent.setup()
    render(<ListingForm />)
    expect(screen.getByText('0/280')).toBeInTheDocument()
    await user.type(screen.getByLabelText(/description/i), 'Sharp')
    expect(screen.getByText('5/280')).toBeInTheDocument()
  })

  it('rejects a description over 280 characters', async () => {
    const user = userEvent.setup()
    render(<ListingForm />)
    fireEvent.change(screen.getByLabelText(/description/i), { target: { value: 'x'.repeat(281) } })
    expect(screen.getByText('281/280')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /list tool/i }))
    expect(await screen.findByText(/280 characters or fewer/i)).toBeInTheDocument()
  })

  it('creates the listing without a photo and returns to my listings', async () => {
    const user = userEvent.setup()
    render(<ListingForm />)
    await fillRequired(user)
    await user.click(screen.getByRole('button', { name: /list tool/i }))

    await waitFor(() =>
      expect(mocks.create).toHaveBeenCalledWith({
        name: 'Hedge trimmer',
        category: 'garden',
        condition: 'like_new',
        description: 'Electric, 50 cm blade.',
      }),
    )
    expect(mocks.toast.success).toHaveBeenCalled()
    expect(mocks.push).toHaveBeenCalledWith('/listings')
  })

  it('uploads a photo, previews it and sends its storage id', async () => {
    const user = userEvent.setup()
    mocks.uploadImpl.mockResolvedValue('kg2photo')
    render(<ListingForm />)

    await user.upload(screen.getByLabelText(/photo/i), photo)
    expect(mocks.uploadImpl).toHaveBeenCalledWith(photo)
    expect(await screen.findByRole('img', { name: /photo preview/i })).toHaveAttribute(
      'src',
      'https://files.example/kg2photo',
    )

    await fillRequired(user)
    await user.click(screen.getByRole('button', { name: /list tool/i }))
    await waitFor(() =>
      expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({ imageId: 'kg2photo' })),
    )
  })

  it('drops the photo when it is removed', async () => {
    const user = userEvent.setup()
    mocks.uploadImpl.mockResolvedValue('kg2photo')
    render(<ListingForm />)
    await user.upload(screen.getByLabelText(/photo/i), photo)
    await user.click(await screen.findByRole('button', { name: /remove photo/i }))
    expect(screen.queryByRole('img', { name: /photo preview/i })).not.toBeInTheDocument()

    await fillRequired(user)
    await user.click(screen.getByRole('button', { name: /list tool/i }))
    await waitFor(() => expect(mocks.create).toHaveBeenCalled())
    expect(mocks.create.mock.calls[0][0]).not.toHaveProperty('imageId')
  })

  it('rejects files that are not images', () => {
    render(<ListingForm />)
    const pdf = new File(['%PDF'], 'manual.pdf', { type: 'application/pdf' })
    fireEvent.change(screen.getByLabelText(/photo/i), { target: { files: [pdf] } })
    expect(screen.getByText(/choose an image file/i)).toBeInTheDocument()
    expect(mocks.uploadImpl).not.toHaveBeenCalled()
  })

  it('rejects images over 5 MB', () => {
    render(<ListingForm />)
    const big = new File(['img'], 'huge.jpg', { type: 'image/jpeg' })
    Object.defineProperty(big, 'size', { value: 5 * 1024 * 1024 + 1 })
    fireEvent.change(screen.getByLabelText(/photo/i), { target: { files: [big] } })
    expect(screen.getByText(/5 MB or smaller/i)).toBeInTheDocument()
    expect(mocks.uploadImpl).not.toHaveBeenCalled()
  })

  it('reports a failed upload', async () => {
    const user = userEvent.setup()
    mocks.uploadImpl.mockRejectedValue(new Error('upload failed: 500'))
    render(<ListingForm />)
    await user.upload(screen.getByLabelText(/photo/i), photo)
    expect(await screen.findByText(/couldn.t upload that photo/i)).toBeInTheDocument()
  })

  it('keeps the form and shows a toast when saving fails', async () => {
    const user = userEvent.setup()
    mocks.create.mockRejectedValue(
      new ConvexError({ code: 'invalid_argument', message: 'image not found' }),
    )
    render(<ListingForm />)
    await fillRequired(user)
    await user.click(screen.getByRole('button', { name: /list tool/i }))
    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith('Image not found'))
    expect(mocks.push).not.toHaveBeenCalled()
  })
})

describe('ListingForm, editing', () => {
  const mine = { ...drillDetail, isMine: true, canRemove: true }

  it('starts from the listing, with its photo', () => {
    render(<ListingForm tool={mine} />)
    expect(screen.getByLabelText(/^name/i)).toHaveValue('Cordless drill')
    expect(screen.getByLabelText(/description/i)).toHaveValue(drillDetail.description)
    expect(screen.getByRole('combobox', { name: /category/i })).toHaveTextContent('Power tools')
    expect(screen.getByRole('combobox', { name: /condition/i })).toHaveTextContent('Good')
    expect(screen.getByRole('img', { name: /current photo/i })).toHaveAttribute('src', drillDetail.imageUrl)
    expect(screen.getByRole('link', { name: /cancel/i })).toHaveAttribute('href', `/tools/${drillDetail._id}`)
  })

  it('saves the changes, keeping the photo, and returns to the tool', async () => {
    const user = userEvent.setup()
    render(<ListingForm tool={mine} />)
    await user.clear(screen.getByLabelText(/^name/i))
    await user.type(screen.getByLabelText(/^name/i), 'Hammer drill ')
    await user.click(screen.getByRole('button', { name: /save changes/i }))

    await waitFor(() =>
      expect(mocks.update).toHaveBeenCalledWith({
        toolId: drillDetail._id,
        name: 'Hammer drill',
        category: 'power_tools',
        condition: 'good',
        description: drillDetail.description,
      }),
    )
    expect(mocks.create).not.toHaveBeenCalled()
    expect(mocks.toast.success).toHaveBeenCalledWith('Saved Hammer drill.')
    expect(mocks.push).toHaveBeenCalledWith(`/tools/${drillDetail._id}`)
  })

  it('removes the current photo', async () => {
    const user = userEvent.setup()
    render(<ListingForm tool={mine} />)
    await user.click(screen.getByRole('button', { name: /remove photo/i }))
    expect(screen.queryByRole('img', { name: /current photo/i })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /save changes/i }))
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ imageId: null })))
  })

  it('replaces the photo with a new upload', async () => {
    const user = userEvent.setup()
    mocks.uploadImpl.mockResolvedValue('kg2new')
    render(<ListingForm tool={mine} />)
    await user.click(screen.getByRole('button', { name: /remove photo/i }))
    await user.upload(screen.getByLabelText(/photo/i), photo)
    await screen.findByRole('img', { name: /photo preview/i })
    await user.click(screen.getByRole('button', { name: /save changes/i }))
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ imageId: 'kg2new' })))
  })

  it('sends no imageId for a listing that never had a photo', async () => {
    const user = userEvent.setup()
    render(<ListingForm tool={{ ...mine, imageUrl: null }} />)
    await user.click(screen.getByRole('button', { name: /save changes/i }))
    await waitFor(() => expect(mocks.update).toHaveBeenCalled())
    expect(mocks.update.mock.calls[0][0]).not.toHaveProperty('imageId')
  })

  it('shows the server’s reason when saving fails', async () => {
    const user = userEvent.setup()
    mocks.update.mockRejectedValue(new ConvexError({ code: 'forbidden', message: 'only the owner can edit this listing' }))
    render(<ListingForm tool={mine} />)
    await user.click(screen.getByRole('button', { name: /save changes/i }))
    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith('Only the owner can edit this listing'))
    expect(mocks.push).not.toHaveBeenCalled()
  })
})
