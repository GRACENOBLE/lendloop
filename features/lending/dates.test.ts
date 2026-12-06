import { describe, expect, it } from 'vitest'
import {
  addDays,
  formatDate,
  formatDateRange,
  fromIsoDate,
  loanDays,
  todayIso,
  toIsoDate,
  validateLoanRange,
} from './dates'

describe('toIsoDate / todayIso', () => {
  it('formats a date as YYYY-MM-DD in local time', () => {
    // 23:30 local on Jan 5 stays Jan 5 whatever the UTC offset is.
    expect(toIsoDate(new Date(2027, 0, 5, 23, 30))).toBe('2027-01-05')
    expect(toIsoDate(new Date(2027, 10, 9, 0, 5))).toBe('2027-11-09')
  })

  it('todayIso uses the given clock', () => {
    expect(todayIso(new Date(2026, 11, 5, 8))).toBe('2026-12-05')
  })
})

describe('addDays', () => {
  it('adds days across month and year ends', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
    expect(addDays('2027-02-28', 1)).toBe('2027-03-01')
    expect(addDays('2027-01-10', -1)).toBe('2027-01-09')
  })
})

describe('loanDays', () => {
  it('counts both the start and the end day', () => {
    expect(loanDays('2027-01-01', '2027-01-01')).toBe(1)
    expect(loanDays('2027-01-01', '2027-01-30')).toBe(30)
  })

  it('returns null for impossible dates', () => {
    expect(loanDays('2027-02-30', '2027-03-01')).toBeNull()
  })
})

describe('validateLoanRange', () => {
  const today = '2027-01-10'

  it('accepts a range starting today', () => {
    expect(validateLoanRange('2027-01-10', '2027-01-12', today)).toBeNull()
  })

  it('accepts a one-day loan and a 30-day loan', () => {
    expect(validateLoanRange('2027-01-11', '2027-01-11', today)).toBeNull()
    expect(validateLoanRange('2027-01-10', '2027-02-08', today)).toBeNull()
  })

  it('requires both dates', () => {
    expect(validateLoanRange('', '2027-01-12', today)).toMatch(/start date/i)
    expect(validateLoanRange('2027-01-10', '', today)).toMatch(/end date/i)
  })

  it('rejects malformed and impossible dates', () => {
    expect(validateLoanRange('2027-1-10', '2027-01-12', today)).toMatch(/valid date/i)
    expect(validateLoanRange('2027-01-10', '2027-02-30', today)).toMatch(/valid date/i)
  })

  it('rejects a start date in the past', () => {
    expect(validateLoanRange('2027-01-09', '2027-01-12', today)).toMatch(/past/i)
  })

  it('rejects an end date before the start date', () => {
    expect(validateLoanRange('2027-01-12', '2027-01-11', today)).toMatch(/before the start/i)
  })

  it('rejects loans longer than 30 days', () => {
    expect(validateLoanRange('2027-01-10', '2027-02-09', today)).toMatch(/30 days/)
  })
})

describe('formatDateRange', () => {
  it('formats a single day', () => {
    expect(formatDateRange('2027-03-04', '2027-03-04')).toBe('Mar 4, 2027')
  })

  it('formats a range within one year', () => {
    expect(formatDateRange('2027-03-04', '2027-03-08')).toBe('Mar 4 – Mar 8, 2027')
  })

  it('formats a range across years', () => {
    expect(formatDateRange('2026-12-30', '2027-01-02')).toBe('Dec 30, 2026 – Jan 2, 2027')
  })

  it('falls back to the raw values for malformed dates', () => {
    expect(formatDateRange('soon', 'later')).toBe('soon – later')
  })
})

describe('fromIsoDate', () => {
  it('gives midnight local time on that day, for date pickers that work in local time', () => {
    const date = fromIsoDate('2026-03-10')!
    expect([date.getFullYear(), date.getMonth(), date.getDate(), date.getHours()]).toEqual([2026, 2, 10, 0])
    expect(toIsoDate(date)).toBe('2026-03-10')
  })

  it('is undefined for a bad date', () => {
    expect(fromIsoDate('')).toBeUndefined()
    expect(fromIsoDate('2027-02-30')).toBeUndefined()
  })
})

describe('formatDate', () => {
  it('reads as a short month, day and year', () => {
    expect(formatDate('2026-03-10')).toBe('Mar 10, 2026')
  })

  it('leaves a bad date as it is', () => {
    expect(formatDate('nope')).toBe('nope')
  })
})
