import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { useState } from 'react'
import { ConvexError } from 'convex/values'
import type { Id } from '@/convex/_generated/dataModel'
import type { UploadState } from '@/lib/useUpload'
import { toolId } from './fixtures'

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  push: vi.fn(),
  uploadImpl: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}))
vi.mock('convex/react', async () => {
  const { getFunctionName } = await import('convex/server')
  return {
    useMutation: (ref: Parameters<typeof getFunctionName>[0]) => {
      if (getFunctionName(ref) !== 'tools:create') throw new Error('unexpected mutation')
      return mocks.create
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

import { NewListingForm } from '../NewListingForm'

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

describe('NewListingForm', () => {
  it('explains what is missing', async () => {
    const user = userEvent.setup()
    render(<NewListingForm />)
    await user.click(screen.getByRole('button', { name: /list tool/i }))

    expect(await screen.findByText('Give your tool a name.')).toBeInTheDocument()
    expect(screen.getByText('Choose a category.')).toBeInTheDocument()
    expect(screen.getByText('Choose a condition.')).toBeInTheDocument()
    expect(screen.getByText('Add a short description.')).toBeInTheDocument()
    expect(mocks.create).not.toHaveBeenCalled()
  })

  it('counts description characters as you type', async () => {
    const user = userEvent.setup()
    render(<NewListingForm />)
    expect(screen.getByText('0/280')).toBeInTheDocument()
    await user.type(screen.getByLabelText(/description/i), 'Sharp')
    expect(screen.getByText('5/280')).toBeInTheDocument()
  })

  it('rejects a description over 280 characters', async () => {
    const user = userEvent.setup()
    render(<NewListingForm />)
    fireEvent.change(screen.getByLabelText(/description/i), { target: { value: 'x'.repeat(281) } })
    expect(screen.getByText('281/280')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /list tool/i }))
    expect(await screen.findByText(/280 characters or fewer/i)).toBeInTheDocument()
  })

  it('creates the listing without a photo and returns to my listings', async () => {
    const user = userEvent.setup()
    render(<NewListingForm />)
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
    expect(posthog.capture).toHaveBeenCalledWith('listing_created', {
      category: 'garden',
      condition: 'like_new',
      has_photo: false,
    })
  })

  it('uploads a photo, previews it and sends its storage id', async () => {
    const user = userEvent.setup()
    mocks.uploadImpl.mockResolvedValue('kg2photo')
    render(<NewListingForm />)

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
    await waitFor(() =>
      expect(posthog.capture).toHaveBeenCalledWith('listing_created', expect.objectContaining({ has_photo: true })),
    )
  })

  it('drops the photo when it is removed', async () => {
    const user = userEvent.setup()
    mocks.uploadImpl.mockResolvedValue('kg2photo')
    render(<NewListingForm />)
    await user.upload(screen.getByLabelText(/photo/i), photo)
    await user.click(await screen.findByRole('button', { name: /remove photo/i }))
    expect(screen.queryByRole('img', { name: /photo preview/i })).not.toBeInTheDocument()

    await fillRequired(user)
    await user.click(screen.getByRole('button', { name: /list tool/i }))
    await waitFor(() => expect(mocks.create).toHaveBeenCalled())
    expect(mocks.create.mock.calls[0][0]).not.toHaveProperty('imageId')
    await waitFor(() =>
      expect(posthog.capture).toHaveBeenCalledWith('listing_created', expect.objectContaining({ has_photo: false })),
    )
  })

  it('rejects files that are not images', () => {
    render(<NewListingForm />)
    const pdf = new File(['%PDF'], 'manual.pdf', { type: 'application/pdf' })
    fireEvent.change(screen.getByLabelText(/photo/i), { target: { files: [pdf] } })
    expect(screen.getByText(/choose an image file/i)).toBeInTheDocument()
    expect(mocks.uploadImpl).not.toHaveBeenCalled()
  })

  it('rejects images over 5 MB', () => {
    render(<NewListingForm />)
    const big = new File(['img'], 'huge.jpg', { type: 'image/jpeg' })
    Object.defineProperty(big, 'size', { value: 5 * 1024 * 1024 + 1 })
    fireEvent.change(screen.getByLabelText(/photo/i), { target: { files: [big] } })
    expect(screen.getByText(/5 MB or smaller/i)).toBeInTheDocument()
    expect(mocks.uploadImpl).not.toHaveBeenCalled()
  })

  it('reports a failed upload', async () => {
    const user = userEvent.setup()
    mocks.uploadImpl.mockRejectedValue(new Error('upload failed: 500'))
    render(<NewListingForm />)
    await user.upload(screen.getByLabelText(/photo/i), photo)
    expect(await screen.findByText(/couldn.t upload that photo/i)).toBeInTheDocument()
  })

  it('keeps the form and shows a toast when saving fails', async () => {
    const user = userEvent.setup()
    mocks.create.mockRejectedValue(
      new ConvexError({ code: 'invalid_argument', message: 'image not found' }),
    )
    render(<NewListingForm />)
    await fillRequired(user)
    await user.click(screen.getByRole('button', { name: /list tool/i }))
    await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith('Image not found'))
    expect(posthog.capture).not.toHaveBeenCalled()
    expect(mocks.push).not.toHaveBeenCalled()
  })
})
