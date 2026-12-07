/**
 * Downloads an image for the seed scripts. Wikimedia refuses requests without a User-Agent,
 * so callers name themselves. Throws unless the response is OK and an `image/*`.
 */
export async function downloadImage(url: string, userAgent: string): Promise<Blob> {
  const res = await fetch(url, { headers: { 'User-Agent': userAgent } })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const contentType = res.headers.get('content-type') ?? ''
  if (!contentType.startsWith('image/')) throw new Error(`not an image (${contentType || 'no content-type'})`)
  return res.blob()
}
