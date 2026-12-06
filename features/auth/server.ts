import { headers } from 'next/headers'
import { safeRedirect } from './redirects'

type SearchParams = Record<string, string | string[] | undefined>

/** This request's origin, as the browser sees it (behind a proxy, from its forwarded headers). */
async function requestOrigin(): Promise<string> {
  const h = await headers()
  const first = (value: string | null) => value?.split(',')[0]?.trim() || null
  const host = first(h.get('x-forwarded-host')) ?? h.get('host') ?? 'localhost:3000'
  const proto = first(h.get('x-forwarded-proto')) ?? (/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? 'http' : 'https')
  return `${proto}://${host}`
}

/**
 * Where an auth page sends people when they're done: the page's `redirect_url` (the
 * first, if repeated) made safe with `safeRedirect`, or `/tools`.
 */
export async function destinationFrom(searchParams: Promise<SearchParams>): Promise<string> {
  const { redirect_url: raw } = await searchParams
  const redirectUrl = Array.isArray(raw) ? raw[0] : raw
  return safeRedirect(redirectUrl, await requestOrigin())
}
