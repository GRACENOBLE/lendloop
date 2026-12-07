// @vitest-environment edge-runtime
import { afterEach, describe, expect, it, vi } from 'vitest'
import { downloadImage } from './images'

function stubFetch(response: Response) {
  const fetchMock = vi.fn<typeof fetch>(async () => response)
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => vi.unstubAllGlobals())

describe('downloadImage', () => {
  it('returns the image and sends the given User-Agent', async () => {
    const fetchMock = stubFetch(new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/jpeg' } }))
    const blob = await downloadImage('https://example.test/a.jpg', 'Test/1.0')
    expect(blob.size).toBe(3)
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get('user-agent')).toBe('Test/1.0')
  })

  it('throws on an error status', async () => {
    stubFetch(new Response('slow down', { status: 429, headers: { 'content-type': 'image/jpeg' } }))
    await expect(downloadImage('https://example.test/a.jpg', 'Test/1.0')).rejects.toThrow('HTTP 429')
  })

  it('throws when the response is not an image', async () => {
    stubFetch(new Response('<html/>', { headers: { 'content-type': 'text/html' } }))
    await expect(downloadImage('https://example.test/a.jpg', 'Test/1.0')).rejects.toThrow(/not an image/)
  })
})
