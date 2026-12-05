import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'

const mocks = vi.hoisted(() => ({
  generateUploadUrl: vi.fn(),
  query: vi.fn(),
  uploadToConvex: vi.fn(),
}))

vi.mock('convex/react', () => ({
  useMutation: () => mocks.generateUploadUrl,
  useConvex: () => ({ query: mocks.query }),
}))
vi.mock('@/lib/storage', () => ({ uploadToConvex: mocks.uploadToConvex }))

import { useUpload } from './useUpload'

const file = new File(['img'], 'photo.jpg', { type: 'image/jpeg' })

beforeEach(() => {
  vi.clearAllMocks()
})

describe('useUpload', () => {
  it('starts idle', () => {
    const { result } = renderHook(() => useUpload())
    expect(result.current).toMatchObject({ isUploading: false, storageId: null, publicUrl: null, error: null })
  })

  it('uploads to the generated URL and exposes the storage id and serving URL', async () => {
    mocks.generateUploadUrl.mockResolvedValue('https://upload.example')
    mocks.uploadToConvex.mockResolvedValue('kg2abc')
    mocks.query.mockResolvedValue('https://files.example/kg2abc')

    const { result } = renderHook(() => useUpload())
    await act(async () => {
      await result.current.upload(file)
    })

    expect(mocks.uploadToConvex).toHaveBeenCalledWith(file, 'https://upload.example')
    expect(mocks.query).toHaveBeenCalledWith(expect.anything(), { storageId: 'kg2abc' })
    expect(result.current).toMatchObject({
      isUploading: false,
      storageId: 'kg2abc',
      publicUrl: 'https://files.example/kg2abc',
      error: null,
    })
  })

  it('sets isUploading while the upload is in progress', async () => {
    let finish!: (id: string) => void
    mocks.generateUploadUrl.mockResolvedValue('https://upload.example')
    mocks.uploadToConvex.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    mocks.query.mockResolvedValue('https://files.example/kg2abc')

    const { result } = renderHook(() => useUpload())
    let pending!: Promise<void>
    act(() => {
      pending = result.current.upload(file)
    })
    expect(result.current.isUploading).toBe(true)

    await act(async () => {
      finish('kg2abc')
      await pending
    })
    expect(result.current.isUploading).toBe(false)
  })

  it('sets error and clears isUploading when a step fails', async () => {
    mocks.generateUploadUrl.mockRejectedValue(new Error('missing or invalid token'))

    const { result } = renderHook(() => useUpload())
    await act(async () => {
      await result.current.upload(file)
    })

    expect(result.current.error?.message).toBe('missing or invalid token')
    expect(result.current.isUploading).toBe(false)
    expect(result.current.storageId).toBeNull()
  })

  it('wraps non-Error failures', async () => {
    mocks.generateUploadUrl.mockRejectedValue('boom')
    const { result } = renderHook(() => useUpload())
    await act(async () => {
      await result.current.upload(file)
    })
    expect(result.current.error).toEqual(new Error('boom'))
  })
})
