import { describe, expect, it } from 'vitest'
import { DEFAULT_REDIRECT, authHref, safeRedirect } from './redirects'

const origin = 'http://localhost:3000'

describe('safeRedirect', () => {
  it('falls back to the board when there is no redirect', () => {
    expect(DEFAULT_REDIRECT).toBe('/tools')
    expect(safeRedirect(undefined, origin)).toBe('/tools')
    expect(safeRedirect(null, origin)).toBe('/tools')
    expect(safeRedirect('', origin)).toBe('/tools')
    expect(safeRedirect('   ', origin)).toBe('/tools')
  })

  it('keeps a relative path with its query and hash', () => {
    expect(safeRedirect('/tools/abc', origin)).toBe('/tools/abc')
    expect(safeRedirect('/tools?category=garden&q=drill', origin)).toBe('/tools?category=garden&q=drill')
    expect(safeRedirect('/listings#top', origin)).toBe('/listings#top')
  })

  it('accepts an absolute same-origin URL, as auth.protect() and bookmarks send', () => {
    expect(safeRedirect('http://localhost:3000/tools/abc?bookmark=1', origin)).toBe('/tools/abc?bookmark=1')
    expect(safeRedirect('https://lendloop.app/requests', 'https://lendloop.app')).toBe('/requests')
  })

  it('rejects other origins', () => {
    expect(safeRedirect('https://evil.example/tools', origin)).toBe('/tools')
    expect(safeRedirect('http://localhost:4000/tools', origin)).toBe('/tools')
    expect(safeRedirect('https://localhost:3000/tools', origin)).toBe('/tools')
  })

  it('rejects protocol-relative and backslash tricks', () => {
    expect(safeRedirect('//evil.example/tools', origin)).toBe('/tools')
    expect(safeRedirect('/\\evil.example', origin)).toBe('/tools')
    expect(safeRedirect('\\\\evil.example', origin)).toBe('/tools')
    expect(safeRedirect('/\t/evil.example', origin)).toBe('/tools')
    expect(safeRedirect('http://localhost:3000//evil.example', origin)).toBe('/tools')
  })

  it('rejects script and other non-web URLs', () => {
    expect(safeRedirect('javascript:alert(1)', origin)).toBe('/tools')
    expect(safeRedirect(' JavaScript:alert(1)', origin)).toBe('/tools')
    expect(safeRedirect('data:text/html,hi', origin)).toBe('/tools')
    expect(safeRedirect('mailto:a@b.c', origin)).toBe('/tools')
  })

  it('does not send people back to the sign-in pages', () => {
    expect(safeRedirect('/login', origin)).toBe('/tools')
    expect(safeRedirect('/register?redirect_url=%2Flistings', origin)).toBe('/tools')
    expect(safeRedirect('http://localhost:3000/sso-callback', origin)).toBe('/tools')
  })

  it('falls back when the origin itself is unusable', () => {
    expect(safeRedirect('/tools/abc', 'not a url')).toBe('/tools')
  })
})

describe('authHref', () => {
  it('leaves the default destination out', () => {
    expect(authHref('/register', '/tools')).toBe('/register')
  })

  it('carries any other destination as redirect_url', () => {
    expect(authHref('/register', '/tools/abc?bookmark=1')).toBe(
      '/register?redirect_url=%2Ftools%2Fabc%3Fbookmark%3D1',
    )
    expect(authHref('/sso-callback', '/listings')).toBe('/sso-callback?redirect_url=%2Flistings')
  })
})
