import { describe, expect, it } from 'vitest'
import { authErrors, errorSummary, MESSAGES } from './errors'

/** Shaped like Clerk's ClerkAPIResponseError: a list of API errors, each with a code. */
function apiError(
  errors: { code: string; message?: string; longMessage?: string; paramName?: string }[],
  status = 422,
) {
  return {
    status,
    errors: errors.map(({ code, message = code, longMessage, paramName }) => ({
      code,
      message,
      longMessage,
      meta: paramName ? { paramName } : {},
    })),
  }
}

describe('authErrors', () => {
  it('returns nothing for no error', () => {
    expect(authErrors(null, 'sign-in')).toEqual({ fields: {}, global: null })
    expect(authErrors(undefined, 'sign-up')).toEqual({ fields: {}, global: null })
  })

  it("doesn't reveal whether the account or the password was wrong", () => {
    const wrongPassword = authErrors(apiError([{ code: 'form_password_incorrect', paramName: 'password' }]), 'sign-in')
    const noAccount = authErrors(apiError([{ code: 'form_identifier_not_found', paramName: 'identifier' }]), 'sign-in')
    const noPassword = authErrors(apiError([{ code: 'strategy_for_user_invalid' }]), 'sign-in')
    for (const result of [wrongPassword, noAccount, noPassword]) {
      expect(result).toEqual({ fields: {}, global: "That email and password don't match." })
    }
  })

  it('points to sign-in when the email already has an account', () => {
    const result = authErrors(apiError([{ code: 'form_identifier_exists', paramName: 'email_address' }]), 'sign-up')
    expect(result.fields.emailAddress).toBe(MESSAGES.emailTaken)
    expect(result.global).toBeNull()
  })

  it('rejects breached passwords, suggesting a reset on sign-in', () => {
    const signUp = authErrors(apiError([{ code: 'form_password_pwned', paramName: 'password' }]), 'sign-up')
    expect(signUp.fields.password).toMatch(/data breach/i)
    const signIn = authErrors(apiError([{ code: 'form_password_pwned', paramName: 'password' }]), 'sign-in')
    expect(signIn.fields.password).toMatch(/forgot password/i)
  })

  it('explains weak or short passwords', () => {
    expect(
      authErrors(apiError([{ code: 'form_password_length_too_short', paramName: 'password' }]), 'sign-up').fields
        .password,
    ).toBe('Use at least 15 characters.')
    expect(
      authErrors(apiError([{ code: 'form_password_not_strong_enough', paramName: 'password' }]), 'reset').fields
        .password,
    ).toBe(MESSAGES.weakPassword)
    expect(
      authErrors(apiError([{ code: 'form_password_validation_failed', paramName: 'password' }]), 'sign-up').fields
        .password,
    ).toBe(MESSAGES.weakPassword)
  })

  it('handles wrong, expired and exhausted codes', () => {
    expect(authErrors(apiError([{ code: 'form_code_incorrect', paramName: 'code' }]), 'sign-in').fields.code).toBe(
      MESSAGES.wrongCode,
    )
    expect(authErrors(apiError([{ code: 'verification_expired', paramName: 'code' }]), 'sign-up').fields.code).toBe(
      MESSAGES.expiredCode,
    )
    expect(authErrors(apiError([{ code: 'verification_failed' }]), 'sign-up').fields.code).toBe(MESSAGES.tooManyCodes)
  })

  it('reports rate limiting by code or by HTTP status', () => {
    expect(authErrors(apiError([{ code: 'too_many_requests' }], 429), 'sign-in').global).toBe(MESSAGES.rateLimited)
    expect(authErrors(apiError([{ code: 'something_else' }], 429), 'sign-in').global).toBe(MESSAGES.rateLimited)
  })

  it('asks for a valid email address', () => {
    expect(
      authErrors(apiError([{ code: 'form_param_format_invalid', paramName: 'email_address' }]), 'sign-up').fields
        .emailAddress,
    ).toBe('Enter a valid email address.')
  })

  it('keeps the reset flow vague about unknown emails', () => {
    const result = authErrors(apiError([{ code: 'form_identifier_not_found', paramName: 'identifier' }]), 'reset')
    expect(result.fields).toEqual({})
    expect(result.global).toBe(MESSAGES.resetUnavailable)
  })

  it('explains accounts without a password in the reset flow', () => {
    expect(authErrors({ code: 'factor_not_found', message: 'Reset password email code factor not found' }, 'reset').global).toBe(
      MESSAGES.noPassword,
    )
  })

  it('maps locked accounts, captcha failures and existing sessions to friendly text', () => {
    expect(authErrors(apiError([{ code: 'user_locked' }], 403), 'sign-in').global).toBe(MESSAGES.locked)
    expect(authErrors(apiError([{ code: 'captcha_invalid' }]), 'sign-up').global).toBe(MESSAGES.captcha)
    expect(authErrors(apiError([{ code: 'session_exists' }]), 'sign-in').global).toBe(MESSAGES.alreadySignedIn)
  })

  it("falls back to Clerk's long message, on the field it names", () => {
    const result = authErrors(
      apiError([{ code: 'form_param_unknown', paramName: 'first_name', longMessage: 'First name is too long.' }]),
      'sign-up',
    )
    expect(result.fields.firstName).toBe('First name is too long.')
    expect(authErrors(apiError([{ code: 'odd', longMessage: 'Something odd happened.' }]), 'sign-in').global).toBe(
      'Something odd happened.',
    )
  })

  it('reads a single error that is not wrapped in a list', () => {
    expect(authErrors({ code: 'form_code_incorrect', message: 'Incorrect code' }, 'sign-up').fields.code).toBe(
      MESSAGES.wrongCode,
    )
  })

  it('uses a generic message for anything unrecognisable', () => {
    expect(authErrors(new Error('boom'), 'sign-in').global).toBe(MESSAGES.generic)
    expect(authErrors('nope', 'sign-in').global).toBe(MESSAGES.generic)
    expect(authErrors({ errors: [] }, 'sign-in').global).toBe(MESSAGES.generic)
  })

  it('keeps the first message per field and sets several fields at once', () => {
    const result = authErrors(
      apiError([
        { code: 'form_identifier_exists', paramName: 'email_address' },
        { code: 'form_password_pwned', paramName: 'password' },
        { code: 'form_password_length_too_short', paramName: 'password' },
      ]),
      'sign-up',
    )
    expect(result.fields.emailAddress).toBe(MESSAGES.emailTaken)
    expect(result.fields.password).toMatch(/data breach/i)
  })
})

describe('errorSummary', () => {
  it('prefers the form-level message, then the first field message', () => {
    expect(errorSummary({ fields: { code: 'Bad code.' }, global: 'Slow down.' })).toBe('Slow down.')
    expect(errorSummary({ fields: { code: 'Bad code.' }, global: null })).toBe('Bad code.')
    expect(errorSummary({ fields: {}, global: null })).toBe(MESSAGES.generic)
  })
})
