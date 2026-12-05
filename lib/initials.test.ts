import { describe, expect, it } from 'vitest'
import { initialsOf } from './initials'

describe('initialsOf', () => {
  it('takes the first letters of the first two names', () => {
    expect(initialsOf('Ada Lovelace', 'ada@example.com')).toBe('AL')
    expect(initialsOf('ada king lovelace', null)).toBe('AK')
  })

  it('falls back to the email, then a question mark', () => {
    expect(initialsOf(null, 'ada@example.com')).toBe('A')
    expect(initialsOf('  ', null)).toBe('?')
  })
})
