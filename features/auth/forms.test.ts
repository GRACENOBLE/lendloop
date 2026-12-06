import { describe, expect, it, vi } from 'vitest'
import { applyAuthErrors, codeSchema, emailSchema, newPasswordSchema } from './forms'

describe('applyAuthErrors', () => {
  it("sets the form's own fields and returns the form-level message", () => {
    const setError = vi.fn()
    const global = applyAuthErrors(
      setError,
      { fields: { password: 'Too weak.' }, global: 'Slow down.' },
      ['emailAddress', 'password'],
    )
    expect(setError).toHaveBeenCalledWith('password', { type: 'server', message: 'Too weak.' })
    expect(global).toBe('Slow down.')
  })

  it("returns a field message the form doesn't have as the form-level message", () => {
    const setError = vi.fn()
    expect(applyAuthErrors(setError, { fields: { emailAddress: 'Taken.' }, global: null }, ['code'])).toBe('Taken.')
    expect(setError).not.toHaveBeenCalled()
  })
})

describe('schemas', () => {
  it('trims and checks email addresses', () => {
    expect(emailSchema.parse('  ada@example.com ')).toBe('ada@example.com')
    expect(emailSchema.safeParse('').error?.issues[0].message).toBe('Enter your email address.')
    expect(emailSchema.safeParse('ada').error?.issues[0].message).toBe('Enter a valid email address.')
  })

  it('wants new passwords of 15 characters or more', () => {
    expect(newPasswordSchema.safeParse('x'.repeat(14)).success).toBe(false)
    expect(newPasswordSchema.safeParse('x'.repeat(15)).success).toBe(true)
  })

  it('wants six-digit codes', () => {
    expect(codeSchema.parse(' 123456 ')).toBe('123456')
    expect(codeSchema.safeParse('12345').success).toBe(false)
    expect(codeSchema.safeParse('12345a').success).toBe(false)
  })
})
