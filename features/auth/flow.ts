/** What a sign-in or sign-up needs next, after a step has succeeded. */
export type NextStep = 'complete' | 'email-code' | 'unsupported'

/**
 * The next sign-in step for a Clerk `signIn.status`. A second factor, or Clerk's
 * `needs_client_trust` (a new device), is offered as an email code when the account
 * supports one; anything else this app can't finish is `unsupported`.
 */
export function signInNextStep(
  status: string | null | undefined,
  secondFactors: readonly { strategy: string }[],
): NextStep {
  if (status === 'complete') return 'complete'
  if (status === 'needs_second_factor' || status === 'needs_client_trust') {
    return secondFactors.some((factor) => factor.strategy === 'email_code') ? 'email-code' : 'unsupported'
  }
  return 'unsupported'
}

/** The next sign-up step for a Clerk `signUp.status` and its `unverifiedFields`. */
export function signUpNextStep(status: string | null | undefined, unverifiedFields: readonly string[]): NextStep {
  if (status === 'complete') return 'complete'
  if (status === 'missing_requirements' && unverifiedFields.includes('email_address')) return 'email-code'
  return 'unsupported'
}

interface Navigation {
  /** Client-side navigation, e.g. Next's `router.replace`. */
  replace: (url: string) => void
  /** A full page load; Clerk may hand back an absolute URL (its Safari cookie refresh). */
  assign?: (url: string) => void
}

/**
 * The `navigate` callback for `signIn.finalize()` / `signUp.finalize()` (Clerk's
 * `SetActiveNavigate`): Clerk calls it just before it activates the new session. The
 * destination goes through `decorateUrl`, which may turn it into an absolute URL that
 * needs a full page load.
 */
export function navigateAfterAuth(destination: string, { replace, assign = (url) => window.location.assign(url) }: Navigation) {
  return async ({ decorateUrl }: { decorateUrl: (url: string) => string }) => {
    const url = decorateUrl(destination)
    if (/^https?:\/\//i.test(url)) assign(url)
    else replace(url)
  }
}

/**
 * Runs a Clerk signal method and returns its error, or null on success. Methods resolve
 * `{ error }`, but a few throw first (e.g. `resetPasswordEmailCode.sendCode()` without a
 * sign-in), so thrown errors are returned the same way.
 */
export async function attempt(method: () => Promise<{ error: unknown }>): Promise<unknown> {
  try {
    const { error } = await method()
    return error ?? null
  } catch (error) {
    return error
  }
}
