import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { uploadToConvex } from './storage'

const mockFetch = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', mockFetch)
})

afterEach(() => {
  vi.unstubAllGlobals()
  mockFetch.mockReset()
})

describe('uploadToConvex', () => {
  it('POSTs the file bytes with its Content-Type to the upload URL', async () => {
    mockFetch.mockResolvedValue(new Response(JSON.stringify({ storageId: 'kg2abc' }), { status: 200 }))
    const file = new File(['img'], 'photo.jpg', { type: 'image/jpeg' })

    await uploadToConvex(file, 'https://example.convex.cloud/api/storage/upload?token=t')

    expect(mockFetch).toHaveBeenCalledWith('https://example.convex.cloud/api/storage/upload?token=t', {
      method: 'POST',
      headers: { 'Content-Type': 'image/jpeg' },
      body: file,
    })
  })

  it('returns the storage id from the response', async () => {
    mockFetch.mockResolvedValue(new Response(JSON.stringify({ storageId: 'kg2abc' }), { status: 200 }))
    const id = await uploadToConvex(new File(['x'], 'a.txt', { type: 'text/plain' }), 'https://u')
    expect(id).toBe('kg2abc')
  })

  it('falls back to application/octet-stream when the file has no type', async () => {
    mockFetch.mockResolvedValue(new Response(JSON.stringify({ storageId: 'kg2abc' }), { status: 200 }))
    await uploadToConvex(new File(['x'], 'blob'), 'https://u')
    expect(mockFetch.mock.calls[0]![1].headers).toEqual({ 'Content-Type': 'application/octet-stream' })
  })

  it('throws on a non-2xx response', async () => {
    mockFetch.mockResolvedValue(new Response('nope', { status: 413 }))
    await expect(uploadToConvex(new File(['x'], 'a.txt'), 'https://u')).rejects.toThrow('upload failed: 413')
  })
})
