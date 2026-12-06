'use client'

import { HandleSSOCallback } from '@clerk/nextjs'
import { Loading03Icon } from '@hugeicons/core-free-icons'
import { useRouter } from 'next/navigation'
import { Icon } from '@/components/common/Icon'
import { navigateAfterAuth } from '../flow'
import { authHref } from '../redirects'
import { AuthHeading } from './AuthParts'

/**
 * Finishes a Google sign-in or sign-up after the OAuth redirect. Clerk's
 * `<HandleSSOCallback>` (the Core 3 custom-flow callback) works out what the attempt
 * needs: it activates the session and calls `navigateToApp`, or hands back to the sign-in
 * or sign-up page when another step (e.g. an emailed code) is needed.
 */
export function SsoCallback({ redirectUrl }: { redirectUrl: string }) {
  const router = useRouter()
  const replace = (url: string) => router.replace(url)

  return (
    <div className="space-y-6">
      <AuthHeading title="Signing you in…">We&apos;re finishing up with Google. This only takes a moment.</AuthHeading>
      <div role="status" className="flex items-center gap-3 text-sm text-muted-foreground">
        <Icon icon={Loading03Icon} className="size-5 animate-spin" />
        Just a moment…
      </div>
      {/* Renders Clerk's captcha mount point, for sign-ups that need one. */}
      <HandleSSOCallback
        navigateToApp={navigateAfterAuth(redirectUrl, { replace })}
        navigateToSignIn={() => replace(authHref('/login', redirectUrl))}
        navigateToSignUp={() => replace(authHref('/register', redirectUrl))}
      />
    </div>
  )
}
