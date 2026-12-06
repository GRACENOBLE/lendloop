import { describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'

const props = vi.hoisted(() => ({ signIn: {} as Record<string, unknown>, signUp: {} as Record<string, unknown> }))

vi.mock('@clerk/nextjs', () => ({
  SignIn: (p: Record<string, unknown>) => {
    props.signIn = p
    return null
  },
  SignUp: (p: Record<string, unknown>) => {
    props.signUp = p
    return null
  },
}))

import LoginPage from '../login/[[...login]]/page'
import RegisterPage from '../register/[[...register]]/page'

// A `redirect_url` search param (set by auth.protect()) takes priority over
// fallbackRedirectUrl, so a deep link still returns to the page that was asked for.
describe('auth pages', () => {
  it('sign-in falls back to the board', () => {
    render(<LoginPage />)
    expect(props.signIn).toMatchObject({ path: '/login', signUpUrl: '/register', fallbackRedirectUrl: '/tools' })
    expect(props.signIn).not.toHaveProperty('forceRedirectUrl')
  })

  it('sign-up falls back to the board', () => {
    render(<RegisterPage />)
    expect(props.signUp).toMatchObject({ path: '/register', signInUrl: '/login', fallbackRedirectUrl: '/tools' })
    expect(props.signUp).not.toHaveProperty('forceRedirectUrl')
  })
})
