import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'

interface CallbackProps {
  navigateToApp: (p: { session: object; decorateUrl: (url: string) => string }) => unknown
  navigateToSignIn: () => void
  navigateToSignUp: () => void
}

const mocks = vi.hoisted(() => ({ props: null as CallbackProps | null, replace: vi.fn() }))
vi.mock('@clerk/nextjs', () => ({
  HandleSSOCallback: (props: CallbackProps) => {
    mocks.props = props
    return <div id="clerk-captcha" />
  },
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: mocks.replace }) }))

import { SsoCallback } from '../SsoCallback'

beforeEach(() => {
  vi.clearAllMocks()
  mocks.props = null
})

describe('SsoCallback', () => {
  it('says it is signing you in while Clerk finishes the redirect', () => {
    render(<SsoCallback redirectUrl="/tools/abc" />)
    expect(screen.getByRole('heading', { level: 1, name: /signing you in/i })).toBeInTheDocument()
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(mocks.props).not.toBeNull()
  })

  it('goes to the destination once the session exists', async () => {
    render(<SsoCallback redirectUrl="/tools/abc" />)
    await mocks.props?.navigateToApp({ session: {}, decorateUrl: (url) => url })
    expect(mocks.replace).toHaveBeenCalledWith('/tools/abc')
  })

  it('returns to sign-in or sign-up, keeping the destination, when more is needed', () => {
    render(<SsoCallback redirectUrl="/tools/abc" />)
    mocks.props?.navigateToSignIn()
    expect(mocks.replace).toHaveBeenLastCalledWith('/login?redirect_url=%2Ftools%2Fabc')
    mocks.props?.navigateToSignUp()
    expect(mocks.replace).toHaveBeenLastCalledWith('/register?redirect_url=%2Ftools%2Fabc')
  })
})
