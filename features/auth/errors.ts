/** Which form the error came from; a few codes read differently in each. */
export type AuthFlow = 'sign-in' | 'sign-up' | 'reset'

/** The form fields an error can be attached to. */
export type AuthField = 'emailAddress' | 'password' | 'code' | 'firstName' | 'lastName'

export interface AuthErrors {
  /** Messages for specific fields, for `form.setError`. */
  fields: Partial<Record<AuthField, string>>
  /** A message for the whole form, shown in an alert above it. */
  global: string | null
}

export const MESSAGES = {
  credentials: "That email and password don't match.",
  emailTaken: 'An account with this email already exists. Sign in instead.',
  invalidEmail: 'Enter a valid email address.',
  breachedSignIn:
    'This password has appeared in a data breach, so it can’t be used any more. Use “Forgot password?” to set a new one.',
  breached: 'This password has appeared in a data breach. Choose a different one.',
  shortPassword: 'Use at least 15 characters.',
  weakPassword: 'Choose a stronger password. A longer phrase of a few unrelated words works well.',
  wrongCode: "That code isn't right. Check the email and try again.",
  expiredCode: 'That code has expired. Send a new one.',
  tooManyCodes: 'Too many wrong codes. Send a new one.',
  rateLimited: 'Too many attempts. Wait a minute, then try again.',
  locked: 'This account is locked after too many attempts. Try again later.',
  captcha: "We couldn't confirm you're a person. Refresh the page and try again.",
  alreadySignedIn: "You're already signed in.",
  resetUnavailable: "We couldn't send a reset code to that email. Check the address and try again.",
  noPassword: "That account doesn't use a password. Try “Continue with Google” instead.",
  generic: 'Something went wrong. Please try again.',
} as const

/** Clerk's snake_case parameter names, as the forms call them. */
const FIELD_BY_PARAM: Record<string, AuthField> = {
  email_address: 'emailAddress',
  identifier: 'emailAddress',
  password: 'password',
  code: 'code',
  first_name: 'firstName',
  last_name: 'lastName',
}

interface ApiErrorLike {
  code?: unknown
  message?: unknown
  longMessage?: unknown
  meta?: { paramName?: unknown } | null
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value : null)

/** The individual errors in a Clerk error: an API response's list, or the error itself. */
function apiErrorsOf(error: Record<string, unknown>): ApiErrorLike[] {
  if (Array.isArray(error.errors)) return error.errors.filter(isObject) as ApiErrorLike[]
  return typeof error.code === 'string' ? [error as ApiErrorLike] : []
}

type Placement = { field: AuthField; message: string } | { global: string }

/** Our message for one Clerk error code, or null to fall back to Clerk's own text. */
function placeCode(code: string, field: AuthField | undefined, flow: AuthFlow): Placement | null {
  switch (code) {
    case 'form_password_incorrect':
    case 'form_identifier_not_found':
    case 'strategy_for_user_invalid':
      return { global: flow === 'reset' ? MESSAGES.resetUnavailable : MESSAGES.credentials }
    case 'form_identifier_exists':
      return { field: 'emailAddress', message: MESSAGES.emailTaken }
    case 'form_password_pwned':
      return { field: 'password', message: flow === 'sign-in' ? MESSAGES.breachedSignIn : MESSAGES.breached }
    case 'form_password_length_too_short':
      return { field: 'password', message: MESSAGES.shortPassword }
    case 'form_password_not_strong_enough':
    case 'form_password_validation_failed':
    case 'form_password_size_in_bytes_exceeded':
      return { field: 'password', message: MESSAGES.weakPassword }
    case 'form_code_incorrect':
      return { field: 'code', message: MESSAGES.wrongCode }
    case 'verification_expired':
      return { field: 'code', message: MESSAGES.expiredCode }
    case 'verification_failed':
      return { field: 'code', message: MESSAGES.tooManyCodes }
    case 'form_param_format_invalid':
    case 'form_param_value_invalid':
      return field === 'emailAddress' ? { field, message: MESSAGES.invalidEmail } : null
    case 'too_many_requests':
      return { global: MESSAGES.rateLimited }
    case 'user_locked':
      return { global: MESSAGES.locked }
    case 'captcha_invalid':
    case 'captcha_unavailable':
    case 'captcha_missing_token':
      return { global: MESSAGES.captcha }
    case 'session_exists':
    case 'identifier_already_signed_in':
      return { global: MESSAGES.alreadySignedIn }
    case 'factor_not_found':
      return flow === 'reset' ? { global: MESSAGES.noPassword } : null
    default:
      return null
  }
}

/**
 * Turns the `error` a Clerk sign-in or sign-up method returned into friendly messages:
 * per-field ones for `form.setError` and at most one for the whole form. Unknown codes
 * use Clerk's long message (meant for users), on the field it names if we have one.
 */
export function authErrors(error: unknown, flow: AuthFlow): AuthErrors {
  const result: AuthErrors = { fields: {}, global: null }
  if (error === null || error === undefined) return result
  if (!isObject(error)) return { fields: {}, global: MESSAGES.generic }
  if (error.status === 429) return { fields: {}, global: MESSAGES.rateLimited }

  for (const apiError of apiErrorsOf(error)) {
    const code = text(apiError.code) ?? ''
    const param = text(apiError.meta?.paramName)
    const field = param ? FIELD_BY_PARAM[param] : undefined
    const placement: Placement = placeCode(code, field, flow) ?? fallback(apiError, field)
    if ('global' in placement) result.global ??= placement.global
    else result.fields[placement.field] ??= placement.message
  }

  if (!result.global && Object.keys(result.fields).length === 0) result.global = MESSAGES.generic
  return result
}

function fallback(apiError: ApiErrorLike, field: AuthField | undefined): Placement {
  const message = text(apiError.longMessage) ?? text(apiError.message) ?? MESSAGES.generic
  return field ? { field, message } : { global: text(apiError.longMessage) ?? MESSAGES.generic }
}

/** One message for places with no fields to attach to: the form-level one, else the first field's. */
export function errorSummary(errors: AuthErrors): string {
  return errors.global ?? Object.values(errors.fields)[0] ?? MESSAGES.generic
}
