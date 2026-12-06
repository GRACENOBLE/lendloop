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

  it('keeps only the latest of overlapping uploads, and stays busy until it finishes', async () => {
    const finish: Record<string, (id: string) => void> = {}
    mocks.generateUploadUrl.mockResolvedValue('https://upload.example')
    mocks.uploadToConvex.mockImplementation(
      (f: File) => new Promise((resolve) => (finish[f.name] = resolve)),
    )
    mocks.query.mockImplementation(
      async (_ref: unknown, { storageId }: { storageId: string }) => `https://files.example/${storageId}`,
    )
    const first = new File(['a'], 'first.jpg', { type: 'image/jpeg' })
    const second = new File(['b'], 'second.jpg', { type: 'image/jpeg' })

    const { result } = renderHook(() => useUpload())
    let firstDone!: Promise<void>
    let secondDone!: Promise<void>
    await act(async () => {
      firstDone = result.current.upload(first)
      secondDone = result.current.upload(second)
    })

    // The earlier upload finishing must neither win nor clear isUploading.
    await act(async () => {
      finish['first.jpg']('kg2first')
      await firstDone
    })
    expect(result.current).toMatchObject({ isUploading: true, storageId: null })

    await act(async () => {
      finish['second.jpg']('kg2second')
      await secondDone
    })
    expect(result.current).toMatchObject({
      isUploading: false,
      storageId: 'kg2second',
      publicUrl: 'https://files.example/kg2second',
    })
  })

  it('ignores an earlier upload that fails after a later one started', async () => {
    const settle: Record<string, { ok: (id: string) => void; fail: (e: Error) => void }> = {}
    mocks.generateUploadUrl.mockResolvedValue('https://upload.example')
    mocks.uploadToConvex.mockImplementation(
      (f: File) => new Promise((ok, fail) => (settle[f.name] = { ok, fail })),
    )
    mocks.query.mockResolvedValue('https://files.example/kg2second')
    const first = new File(['a'], 'first.jpg', { type: 'image/jpeg' })
    const second = new File(['b'], 'second.jpg', { type: 'image/jpeg' })

    const { result } = renderHook(() => useUpload())
    let firstDone!: Promise<void>
    let secondDone!: Promise<void>
    await act(async () => {
      firstDone = result.current.upload(first)
      secondDone = result.current.upload(second)
    })
    await act(async () => {
      settle['second.jpg'].ok('kg2second')
      await secondDone
      settle['first.jpg'].fail(new Error('network'))
      await firstDone
    })
    expect(result.current).toMatchObject({ isUploading: false, storageId: 'kg2second', error: null })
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
