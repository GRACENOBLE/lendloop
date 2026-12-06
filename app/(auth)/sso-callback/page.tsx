import type { Metadata } from 'next'
import { SsoCallback } from '@/features/auth/components/SsoCallback'
import { destinationFrom } from '@/features/auth/server'

export const metadata: Metadata = { title: 'Signing you in · LendLoop' }

/**
 * Where Google sends people back (the `redirectCallbackUrl` of `signIn.sso()` /
 * `signUp.sso()`). No signed-in redirect here: the session is only activated by the
 * callback itself.
 */
export default async function SsoCallbackPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  return <SsoCallback redirectUrl={await destinationFrom(searchParams)} />
}
