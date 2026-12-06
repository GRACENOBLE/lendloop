import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'

type SearchParams = Record<string, string | string[] | undefined>

const mocks = vi.hoisted(() => ({
  userId: null as string | null,
  headers: new Headers({ host: 'localhost:3000' }),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`)
  }),
  props: {} as Record<string, { redirectUrl?: string }>,
}))

vi.mock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId: mocks.userId }) }))
vi.mock('next/navigation', () => ({ redirect: mocks.redirect }))
vi.mock('next/headers', () => ({ headers: async () => mocks.headers }))

// The forms have their own tests; here they only record what the page gave them.
const recorder = vi.hoisted(() => (name: string) => (props: { redirectUrl: string }) => {
  mocks.props[name] = props
  return null
})
vi.mock('@/features/auth/components/SignInForm', () => ({ SignInForm: recorder('signIn') }))
vi.mock('@/features/auth/components/SignUpForm', () => ({ SignUpForm: recorder('signUp') }))
vi.mock('@/features/auth/components/SsoCallback', () => ({ SsoCallback: recorder('ssoCallback') }))
vi.mock('@/components/common/GlyphField', () => ({ default: () => null }))

import AuthLayout from '../layout'
import LoginPage from '../login/page'
import RegisterPage from '../register/page'
import SsoCallbackPage from '../sso-callback/page'

const params = (query: SearchParams = {}) => ({ searchParams: Promise.resolve(query) })

beforeEach(() => {
  vi.clearAllMocks()
  mocks.userId = null
  mocks.headers = new Headers({ host: 'localhost:3000' })
  mocks.props = {}
})

describe.each([
  { name: 'sign-in', Page: LoginPage, form: 'signIn' },
  { name: 'sign-up', Page: RegisterPage, form: 'signUp' },
])('$name page', ({ Page, form }) => {
  it('heads for the board without a redirect_url', async () => {
    render(await Page(params()))
    expect(mocks.props[form]).toEqual({ redirectUrl: '/tools' })
  })

  it('keeps an absolute same-origin redirect_url, as auth.protect() sends it', async () => {
    render(await Page(params({ redirect_url: 'http://localhost:3000/tools/abc?bookmark=1' })))
    expect(mocks.props[form]).toEqual({ redirectUrl: '/tools/abc?bookmark=1' })
  })

  it('keeps a relative redirect_url and uses the first of several', async () => {
    render(await Page(params({ redirect_url: ['/listings', '/requests'] })))
    expect(mocks.props[form]).toEqual({ redirectUrl: '/listings' })
  })

  it('ignores a redirect_url to another site', async () => {
    render(await Page(params({ redirect_url: 'https://evil.example/tools' })))
    expect(mocks.props[form]).toEqual({ redirectUrl: '/tools' })
  })

  it('reads the origin from forwarded headers behind a proxy', async () => {
    mocks.headers = new Headers({
      host: 'internal:8080',
      'x-forwarded-host': 'lendloop.app',
      'x-forwarded-proto': 'https',
    })
    render(await Page(params({ redirect_url: 'https://lendloop.app/requests' })))
    expect(mocks.props[form]).toEqual({ redirectUrl: '/requests' })
  })

  it('sends signed-in visitors straight to the destination', async () => {
    mocks.userId = 'user_1'
    await expect(Page(params({ redirect_url: '/requests' }))).rejects.toThrow('NEXT_REDIRECT')
    expect(mocks.redirect).toHaveBeenCalledWith('/requests')
    expect(mocks.props[form]).toBeUndefined()
  })
})

describe('SSO callback page', () => {
  it('passes the safe destination on', async () => {
    render(await SsoCallbackPage(params({ redirect_url: '/tools/abc' })))
    expect(mocks.props.ssoCallback).toEqual({ redirectUrl: '/tools/abc' })
  })

  it('falls back to the board for unsafe destinations', async () => {
    render(await SsoCallbackPage(params({ redirect_url: 'javascript:alert(1)' })))
    expect(mocks.props.ssoCallback).toEqual({ redirectUrl: '/tools' })
  })
})

describe('auth layout', () => {
  it('wraps the pages in the split-screen shell', () => {
    const { getByText } = render(<AuthLayout>form here</AuthLayout>)
    expect(getByText('form here')).toBeInTheDocument()
    expect(getByText("Borrow what you need. Lend what you don't.")).toBeInTheDocument()
  })
})
