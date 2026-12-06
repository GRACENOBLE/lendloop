import { describe, expect, it, vi } from 'vitest'
import { attempt, navigateAfterAuth, signInNextStep, signUpNextStep } from './flow'

describe('signInNextStep', () => {
  it('finishes a complete sign-in', () => {
    expect(signInNextStep('complete', [])).toBe('complete')
  })

  it('asks for an email code for a second factor or a new device', () => {
    const factors = [{ strategy: 'email_code' }]
    expect(signInNextStep('needs_second_factor', factors)).toBe('email-code')
    expect(signInNextStep('needs_client_trust', factors)).toBe('email-code')
  })

  it("gives up on second factors it can't offer", () => {
    expect(signInNextStep('needs_second_factor', [{ strategy: 'totp' }])).toBe('unsupported')
    expect(signInNextStep('needs_client_trust', [])).toBe('unsupported')
  })

  it('treats any other status as unsupported', () => {
    expect(signInNextStep('needs_new_password', [])).toBe('unsupported')
    expect(signInNextStep('needs_first_factor', [])).toBe('unsupported')
    expect(signInNextStep(null, [])).toBe('unsupported')
  })
})

describe('signUpNextStep', () => {
  it('finishes a complete sign-up', () => {
    expect(signUpNextStep('complete', [])).toBe('complete')
  })

  it('verifies an unverified email address', () => {
    expect(signUpNextStep('missing_requirements', ['email_address'])).toBe('email-code')
  })

  it('treats anything else as unsupported', () => {
    expect(signUpNextStep('missing_requirements', [])).toBe('unsupported')
    expect(signUpNextStep('missing_requirements', ['phone_number'])).toBe('unsupported')
    expect(signUpNextStep('abandoned', [])).toBe('unsupported')
  })
})

describe('navigateAfterAuth', () => {
  it('navigates in the app to the decorated destination', async () => {
    const replace = vi.fn()
    const assign = vi.fn()
    const decorateUrl = vi.fn((url: string) => url)
    await navigateAfterAuth('/tools/abc?bookmark=1', { replace, assign })({ decorateUrl })
    expect(decorateUrl).toHaveBeenCalledWith('/tools/abc?bookmark=1')
    expect(replace).toHaveBeenCalledWith('/tools/abc?bookmark=1')
    expect(assign).not.toHaveBeenCalled()
  })

  it('does a full page load when Clerk decorates it into an absolute URL', async () => {
    const replace = vi.fn()
    const assign = vi.fn()
    const decorated = 'https://clerk.example/v1/client/touch?redirect_url=%2Ftools'
    await navigateAfterAuth('/tools', { replace, assign })({ decorateUrl: () => decorated })
    expect(assign).toHaveBeenCalledWith(decorated)
    expect(replace).not.toHaveBeenCalled()
  })
})

describe('attempt', () => {
  it('returns null when the Clerk method succeeds', async () => {
    expect(await attempt(async () => ({ error: null }))).toBeNull()
  })

  it('returns the error a Clerk method resolved with', async () => {
    const error = { code: 'form_code_incorrect' }
    expect(await attempt(async () => ({ error }))).toBe(error)
  })

  it('returns what a Clerk method threw, since some throw before returning { error }', async () => {
    const error = new Error('Cannot reset password without a sign in.')
    expect(
      await attempt(async () => {
        throw error
      }),
    ).toBe(error)
  })
})
