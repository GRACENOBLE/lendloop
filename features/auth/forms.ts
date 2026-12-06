import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'
import { z } from 'zod'
import type { AuthErrors, AuthField } from './errors'

/** Clerk's password rule for this instance (Dashboard: minimum length 15). */
export const PASSWORD_MIN = 15

export const emailSchema = z
  .string()
  .trim()
  .min(1, 'Enter your email address.')
  .pipe(z.email('Enter a valid email address.'))

export const newPasswordSchema = z.string().min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`)

export const codeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Enter the 6-digit code from the email.')

/**
 * Puts mapped Clerk errors on a react-hook-form form: messages for fields the form has go
 * on those fields; the rest (and the form-level message) come back for the form's alert.
 */
export function applyAuthErrors<T extends FieldValues>(
  setError: UseFormSetError<T>,
  errors: AuthErrors,
  formFields: readonly (AuthField & Path<T>)[],
): string | null {
  let global = errors.global
  for (const [field, message] of Object.entries(errors.fields) as [AuthField, string][]) {
    const formField = formFields.find((name) => name === field)
    if (formField) setError(formField, { type: 'server', message })
    else global ??= message
  }
  return global
}
