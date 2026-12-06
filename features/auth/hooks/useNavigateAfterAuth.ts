'use client'

import { useRouter } from 'next/navigation'
import { navigateAfterAuth } from '../flow'

/**
 * The `navigate` callback to pass to Clerk's `signIn.finalize()` / `signUp.finalize()`:
 * replaces the auth page with `destination` (already checked by `safeRedirect`).
 */
export function useNavigateAfterAuth(destination: string) {
  const router = useRouter()
  return navigateAfterAuth(destination, { replace: (url) => router.replace(url) })
}
