import { vi } from 'vitest'

type Result = { error: unknown }
const ok = () => vi.fn<(...args: unknown[]) => Promise<Result>>(async () => ({ error: null }))

/**
 * Stand-ins for the `signIn` / `signUp` objects from Clerk's `useSignIn()` / `useSignUp()`
 * (Core 3 signal API): every method resolves `{ error: null }` unless a test says otherwise,
 * and the status fields are plain properties a test (or a method's implementation) sets.
 */
export function fakeSignIn() {
  return {
    status: 'needs_identifier' as string,
    identifier: null as string | null,
    supportedSecondFactors: [] as { strategy: string; safeIdentifier?: string }[],
    create: ok(),
    password: ok(),
    sso: ok(),
    finalize: ok(),
    reset: ok(),
    mfa: { sendEmailCode: ok(), verifyEmailCode: ok() },
    resetPasswordEmailCode: { sendCode: ok(), verifyCode: ok(), submitPassword: ok() },
  }
}

export function fakeSignUp() {
  return {
    status: null as string | null,
    emailAddress: null as string | null,
    unverifiedFields: [] as string[],
    password: ok(),
    sso: ok(),
    finalize: ok(),
    reset: ok(),
    verifications: { sendEmailCode: ok(), verifyEmailCode: ok() },
  }
}

export type FakeSignIn = ReturnType<typeof fakeSignIn>
export type FakeSignUp = ReturnType<typeof fakeSignUp>

/** Makes `finalize` call the `navigate` it was given, as Clerk does before activating the session. */
export function finalizeNavigates(resource: { finalize: ReturnType<typeof ok> }) {
  resource.finalize.mockImplementation(async (...args: unknown[]) => {
    const params = args[0] as { navigate?: (p: { session: object; decorateUrl: (u: string) => string }) => unknown }
    await params?.navigate?.({ session: {}, decorateUrl: (url) => url })
    return { error: null }
  })
}

/** A Clerk API error response, as the methods return it in `{ error }`. */
export function clerkError(code: string, paramName?: string, status = 422) {
  return {
    status,
    errors: [{ code, message: code, longMessage: undefined, meta: paramName ? { paramName } : {} }],
  }
}

/** A promise that never settles, to hold a method "in flight". */
export const pending = () => new Promise<Result>(() => {})
