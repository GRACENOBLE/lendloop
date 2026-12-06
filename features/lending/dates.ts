import { MAX_LOAN_DAYS, parseIsoDate } from '@/convex/lib/lending'

export { MAX_LOAN_DAYS }

const DAY_MS = 86_400_000

const pad = (n: number) => String(n).padStart(2, '0')

/** `YYYY-MM-DD` for a date in the browser's local time zone. */
export function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/**
 * Midnight local time on a `YYYY-MM-DD` date, the reverse of `toIsoDate`: what date pickers
 * work with. Undefined for a bad date.
 */
export function fromIsoDate(iso: string): Date | undefined {
  if (parseIsoDate(iso) === null) return undefined
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** Today in the browser's local time zone, as `YYYY-MM-DD`. */
export function todayIso(now: Date = new Date()): string {
  return toIsoDate(now)
}

/** Shifts a `YYYY-MM-DD` date by whole days. */
export function addDays(iso: string, days: number): string {
  const ms = parseIsoDate(iso)
  if (ms === null) return iso
  return new Date(ms + days * DAY_MS).toISOString().slice(0, 10)
}

/** Length of a loan in days, counting both the start and end day; null for bad dates. */
export function loanDays(startDate: string, endDate: string): number | null {
  const start = parseIsoDate(startDate)
  const end = parseIsoDate(endDate)
  if (start === null || end === null) return null
  return (end - start) / DAY_MS + 1
}

/**
 * Checks a requested loan period before it is sent, mirroring `loans.request` on the
 * server. `today` is the borrower's local date; the server accepts anything from
 * yesterday in UTC, which is never later than the local date, so a period that passes
 * here passes there. Returns an error message, or null when the period is fine.
 */
export function validateLoanRange(startDate: string, endDate: string, today: string): string | null {
  if (!startDate) return 'Choose a start date.'
  if (!endDate) return 'Choose an end date.'
  const start = parseIsoDate(startDate)
  const end = parseIsoDate(endDate)
  if (start === null || end === null) return 'Enter a valid date.'
  if (startDate < today) return "The start date can't be in the past."
  if (end < start) return "The end date can't be before the start date."
  if ((end - start) / DAY_MS + 1 > MAX_LOAN_DAYS) {
    return `A loan can last at most ${MAX_LOAN_DAYS} days.`
  }
  return null
}

const monthDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const monthDayYear = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

/** "Mar 4, 2027"; a bad date is shown as it is. */
export function formatDate(iso: string): string {
  const ms = parseIsoDate(iso)
  return ms === null ? iso : monthDayYear.format(ms)
}

/** "Mar 4, 2027", "Mar 4 – Mar 8, 2027" or "Dec 30, 2026 – Jan 2, 2027". */
export function formatDateRange(startDate: string, endDate: string): string {
  const start = parseIsoDate(startDate)
  const end = parseIsoDate(endDate)
  if (start === null || end === null) return `${startDate} – ${endDate}`
  if (start === end) return monthDayYear.format(start)
  const sameYear = startDate.slice(0, 4) === endDate.slice(0, 4)
  return `${(sameYear ? monthDay : monthDayYear).format(start)} – ${monthDayYear.format(end)}`
}
